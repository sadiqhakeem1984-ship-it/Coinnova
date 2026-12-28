package com.coinnova.wallet.security

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.io.IOException
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Native-only encrypted secret storage.
 *
 * Call only from trusted native wallet code. Never expose loadSecret() or raw secret bytes
 * through a JavaScript/WebView bridge. This class deliberately provides no signing API.
 */
/**
 * The device-bound wrapping key can no longer be used (for example, after a
 * security-sensitive biometric/device credential change). The encrypted
 * wallet record is deliberately preserved; recovery must be explicit.
 */
internal class WalletKeyInvalidatedException(cause: Throwable) :
    GeneralSecurityException("Wallet device key was invalidated; restore with the recovery phrase", cause)

internal class KeystoreVault(noBackupDirectory: File, walletId: String) {
    init {
        require(walletId.matches(Regex("[A-Za-z0-9_-]{1,64}"))) { "Invalid wallet identifier" }
    }

    private val file = AtomicFile(File(noBackupDirectory, "$DATA_FILE_PREFIX$walletId.v1"))
    private val keyAlias = "$KEY_ALIAS_PREFIX.$walletId"
    private val aad = "CoinNova|wallet-secret|v1|$walletId".toByteArray(Charsets.UTF_8)

    /** True when an encrypted record exists; does not attempt decryption. */
    @Synchronized
    fun hasSecret(): Boolean = synchronized(PROCESS_WRITE_LOCK) {
        file.baseFile.exists()
    }

    /**
     * Saves only when no wallet record exists. The check and write share this
     * vault instance's monitor so concurrent native import calls cannot overwrite.
     */
    @Synchronized
    @Throws(IOException::class, GeneralSecurityException::class)
    fun saveSecretIfAbsent(secret: ByteArray) {
        synchronized(PROCESS_WRITE_LOCK) {
            check(!file.baseFile.exists()) { "A wallet is already stored on this device" }
            saveSecret(secret)
        }
    }

    @Synchronized
    @Throws(IOException::class, GeneralSecurityException::class)
    fun saveSecret(secret: ByteArray) {
        // Serialize every write to this wallet file across vault instances.
        // This includes explicit replacement racing with a first-time import.
        synchronized(PROCESS_WRITE_LOCK) {
            require(secret.isNotEmpty()) { "Secret must not be empty" }
            require(secret.size <= MAX_SECRET_BYTES) { "Secret is too large" }

            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
            cipher.updateAAD(aad)
            val encrypted = cipher.doFinal(secret)
            val iv = cipher.iv
            var payload: ByteArray? = null
            try {
                check(iv.size == GCM_IV_BYTES) { "Unexpected AES-GCM IV size" }

                payload = ByteArray(1 + iv.size + encrypted.size)
                payload[0] = FORMAT_VERSION
                System.arraycopy(iv, 0, payload, 1, iv.size)
                System.arraycopy(encrypted, 0, payload, 1 + iv.size, encrypted.size)

                var output: java.io.FileOutputStream? = null
                try {
                    output = file.startWrite()
                    output.write(payload)
                    output.fd.sync()
                    file.finishWrite(output)
                } catch (failure: Exception) {
                    if (output != null) {
                        try {
                            file.failWrite(output)
                        } catch (rollbackFailure: Exception) {
                            failure.addSuppressed(rollbackFailure)
                        }
                    }
                    throw failure
                }
            } finally {
                payload?.fill(0)
                encrypted.fill(0)
                iv.fill(0)
            }
        }
    }

    @Synchronized
    @Throws(IOException::class, GeneralSecurityException::class)
    fun loadSecret(): ByteArray? {
        // Prevent reads racing writes or key deletion through another vault instance.
        synchronized(PROCESS_WRITE_LOCK) {
        if (!file.baseFile.exists()) return null
        val storedLength = file.baseFile.length()
        require(storedLength in MIN_PAYLOAD_BYTES.toLong()..MAX_PAYLOAD_BYTES.toLong()) { "Vault data size is invalid" }
        val payload = file.openRead().use { it.readBytes() }
        try {
            require(payload.size.toLong() == storedLength) { "Vault data changed while being read" }
            require(payload.size >= 1 + GCM_IV_BYTES + GCM_TAG_BYTES) { "Vault data is truncated" }
            require(payload[0] == FORMAT_VERSION) { "Unsupported vault format" }
            val iv = payload.copyOfRange(1, 1 + GCM_IV_BYTES)
            val ciphertext = payload.copyOfRange(1 + GCM_IV_BYTES, payload.size)
            try {
                val cipher = Cipher.getInstance(TRANSFORMATION)
                cipher.init(Cipher.DECRYPT_MODE, getExistingKey(), GCMParameterSpec(128, iv))
                cipher.updateAAD(aad)
                return cipher.doFinal(ciphertext)
            } catch (failure: GeneralSecurityException) {
                // Keystore providers may report invalidation directly or wrap it in
                // UnrecoverableKeyException while retrieving/initializing the key.
                // Preserve unrelated failures (including GCM authentication failures).
                throw normalizeBiometricKeyFailure(failure)
            } finally {
                iv.fill(0)
                ciphertext.fill(0)
            }
        } finally {
            payload.fill(0)
        }
        }
    }

    @Synchronized
    @Throws(IOException::class, GeneralSecurityException::class)
    fun deleteSecret() {
        synchronized(PROCESS_WRITE_LOCK) {
            file.delete()
            val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE)
            keyStore.load(null)
            if (keyStore.containsAlias(keyAlias)) keyStore.deleteEntry(keyAlias)
        }
    }

    private fun getExistingKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE)
        keyStore.load(null)
        return keyStore.getKey(keyAlias, null) as? SecretKey
            ?: throw GeneralSecurityException("Wallet encryption key is missing; recovery is required")
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE)
        keyStore.load(null)
        (keyStore.getKey(keyAlias, null) as? SecretKey)?.let { return it }

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                keyAlias,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setKeySize(256)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .setUserAuthenticationRequired(false)
                .build()
        )
        return generator.generateKey()
    }

    private companion object {
        // Protects the file-exists check plus AtomicFile write across vault instances
        // in this app process (for example, overlapping Activity instances).
        val PROCESS_WRITE_LOCK = Any()
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val KEY_ALIAS_PREFIX = "coinnova.wallet.secret.v1"
        const val DATA_FILE_PREFIX = "wallet-secret-"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val FORMAT_VERSION: Byte = 1
        const val GCM_IV_BYTES = 12
        const val GCM_TAG_BYTES = 16
        const val MAX_SECRET_BYTES = 16 * 1024
        const val MIN_PAYLOAD_BYTES = 1 + GCM_IV_BYTES + GCM_TAG_BYTES
        const val MAX_PAYLOAD_BYTES = MIN_PAYLOAD_BYTES + MAX_SECRET_BYTES
    }
}

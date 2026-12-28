package com.coinnova.wallet.security

import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity
import android.util.AtomicFile
import java.io.File
import java.io.IOException
import java.security.GeneralSecurityException
import javax.crypto.Cipher

/**
 * Biometric-gated encrypted record store. This is a separate store and does
 * not migrate or replace existing KeystoreVault records.
 *
 * Secret bytes are delivered only to trusted native callbacks after the
 * CryptoObject prompt succeeds. Never pass callbacks or returned bytes to JS.
 */
private const val BIOMETRIC_FORMAT_VERSION: Byte = 1
private const val BIOMETRIC_GCM_IV_BYTES = 12
private const val BIOMETRIC_GCM_TAG_BYTES = 16
private const val BIOMETRIC_MAX_SECRET_BYTES = 16 * 1024
private const val BIOMETRIC_MIN_PAYLOAD_BYTES = 1 + BIOMETRIC_GCM_IV_BYTES + BIOMETRIC_GCM_TAG_BYTES
private const val BIOMETRIC_MAX_PAYLOAD_BYTES = BIOMETRIC_MIN_PAYLOAD_BYTES + BIOMETRIC_MAX_SECRET_BYTES

internal fun validateBiometricEnvelope(payload: ByteArray) {
    require(payload.size in BIOMETRIC_MIN_PAYLOAD_BYTES..BIOMETRIC_MAX_PAYLOAD_BYTES) {
        "Biometric wallet data size is invalid"
    }
    require(payload[0] == BIOMETRIC_FORMAT_VERSION) {
        "Biometric wallet data format is unsupported"
    }
}

internal class BiometricSecretStore(
    private val directory: File,
    private val walletId: String,
    private val keyVault: BiometricKeyVault = BiometricKeyVault(walletId)
) {
    init {
        require(walletId.matches(Regex("[A-Za-z0-9_-]{1,64}"))) { "Invalid wallet identifier" }
        require(directory.exists() || directory.mkdirs()) { "Unable to create secure storage directory" }
    }

    private val file = AtomicFile(File(directory, "biometric-wallet-$walletId.v1"))
    private val aad = "CoinNova|biometric-wallet|v1|$walletId".toByteArray(Charsets.UTF_8)

    fun canAuthenticate(activity: FragmentActivity): Int = keyVault.canAuthenticate(activity)

    @Throws(GeneralSecurityException::class)
    fun beginSave(
        activity: FragmentActivity,
        secret: ByteArray,
        onSaved: () -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt {
        require(secret.isNotEmpty()) { "Secret must not be empty" }
        require(secret.size <= MAX_SECRET_BYTES) { "Secret is too large" }
        synchronized(STORE_FILE_LOCK) {
            check(!file.baseFile.exists()) {
                "A biometric wallet already exists; replacement requires a separate recovery-confirmed flow"
            }
        }
        val pendingSecret = secret.copyOf()
        val cipher = try {
            keyVault.newEncryptionCipher()
        } catch (failure: Exception) {
            pendingSecret.fill(0)
            throw failure
        }
        return try {
            keyVault.authenticateCipher(
            activity = activity,
            cipher = cipher,
            title = "Protect CoinNova wallet",
            subtitle = "Authenticate to encrypt this wallet on this device",
            onAuthenticated = { authenticated ->
                try {
                    authenticated.updateAAD(aad)
                    val encrypted = authenticated.doFinal(pendingSecret)
                    val iv = authenticated.iv
                    try {
                        require(iv.size == GCM_IV_BYTES) { "Unexpected AES-GCM IV size" }
                        val payload = ByteArray(1 + iv.size + encrypted.size)
                        payload[0] = FORMAT_VERSION
                        System.arraycopy(iv, 0, payload, 1, iv.size)
                        System.arraycopy(encrypted, 0, payload, 1 + iv.size, encrypted.size)
                        try {
                            writeAtomically(payload)
                        } finally {
                            payload.fill(0)
                        }
                    } finally {
                        encrypted.fill(0)
                        iv.fill(0)
                        pendingSecret.fill(0)
                    }
                } catch (failure: Exception) {
                    pendingSecret.fill(0)
                    onError(BiometricPrompt.ERROR_UNABLE_TO_PROCESS, failure.message ?: "Wallet encryption failed")
                    return@authenticateCipher
                }
                // Keep application callback failures separate from crypto/storage failures.
                onSaved()
            },
            onError = { code, message ->
                pendingSecret.fill(0)
                onError(code, message)
            },
            // BiometricPrompt keeps the prompt active after a non-match and
            // may deliver a later success. Retain the pending bytes until a
            // terminal error/cancel or successful encryption callback.
            onFailed = {
                onFailed()
            }
            )
        } catch (failure: Exception) {
            pendingSecret.fill(0)
            throw failure
        }
    }

    fun beginLoad(
        activity: FragmentActivity,
        onLoaded: (ByteArray) -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt {
        val payload = readPayload()
        val iv = payload.copyOfRange(1, 1 + GCM_IV_BYTES)
        val ciphertext = payload.copyOfRange(1 + GCM_IV_BYTES, payload.size)
        return try {
            val cipher = keyVault.newDecryptionCipher(iv)
            keyVault.authenticateCipher(
                activity = activity,
                cipher = cipher,
                title = "Unlock CoinNova wallet",
                subtitle = "Authenticate to decrypt this wallet on this device",
                onAuthenticated = { authenticated ->
                    val secret = try {
                        authenticated.updateAAD(aad)
                        authenticated.doFinal(ciphertext)
                    } catch (failure: Exception) {
                        try {
                            onError(BiometricPrompt.ERROR_UNABLE_TO_PROCESS, failure.message ?: "Wallet decryption failed")
                        } finally {
                            payload.fill(0)
                            iv.fill(0)
                            ciphertext.fill(0)
                        }
                        return@authenticateCipher
                    }
                    try {
                        // The byte array is valid only during this trusted native callback.
                        onLoaded(secret)
                    } finally {
                        secret.fill(0)
                        payload.fill(0)
                        iv.fill(0)
                        ciphertext.fill(0)
                    }
                },
                onError = { code, message ->
                    payload.fill(0)
                    iv.fill(0)
                    ciphertext.fill(0)
                    onError(code, message)
                },
                // A non-match is not terminal: the system prompt remains
                // active for another attempt. Keep the ciphertext until success
                // or a terminal authentication error/cancel.
                onFailed = {
                    onFailed()
                }
            )
        } catch (failure: Exception) {
            payload.fill(0)
            iv.fill(0)
            ciphertext.fill(0)
            throw failure
        }
    }

    @Throws(IOException::class)
    fun delete() = synchronized(STORE_FILE_LOCK) {
        file.delete()
        keyVault.deleteKey()
    }

    private fun readPayload(): ByteArray = synchronized(STORE_FILE_LOCK) {
        require(file.baseFile.exists()) { "Biometric wallet does not exist" }
        val length = file.baseFile.length()
        require(length in MIN_PAYLOAD_BYTES.toLong()..MAX_PAYLOAD_BYTES.toLong()) {
            "Biometric wallet data size is invalid"
        }
        val payload = file.openRead().use { it.readBytes() }
        try {
            require(payload.size.toLong() == length) { "Biometric wallet data changed while being read" }
            validateBiometricEnvelope(payload)
            payload
        } catch (failure: Exception) {
            payload.fill(0)
            throw failure
        }
    }

    private fun writeAtomically(payload: ByteArray) = synchronized(STORE_FILE_LOCK) {
        check(!file.baseFile.exists()) {
            "A biometric wallet already exists; refusing to overwrite wallet ciphertext"
        }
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
    }

    private companion object {
        // AtomicFile operations for a wallet must serialize across store instances.
        val STORE_FILE_LOCK = Any()
        const val FORMAT_VERSION: Byte = BIOMETRIC_FORMAT_VERSION
        const val GCM_IV_BYTES = BIOMETRIC_GCM_IV_BYTES
        const val MAX_SECRET_BYTES = BIOMETRIC_MAX_SECRET_BYTES
        const val MIN_PAYLOAD_BYTES = BIOMETRIC_MIN_PAYLOAD_BYTES
        const val MAX_PAYLOAD_BYTES = BIOMETRIC_MAX_PAYLOAD_BYTES
    }
}

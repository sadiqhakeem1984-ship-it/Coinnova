package com.coinnova.wallet.security

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import java.security.GeneralSecurityException
import java.security.KeyStore
import java.security.UnrecoverableKeyException
import java.util.concurrent.Executor
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Per-operation strong-biometric gate for a dedicated wallet wrapping key.
 *
 * This is deliberately separate from KeystoreVault's current non-authenticated
 * storage key. Do not switch existing wallet records to this key until an
 * explicit migration/recovery flow is implemented and tested.
 *
 * The CryptoObject-bound prompt is biometric-only. Device-credential fallback
 * is intentionally not mixed into a CryptoObject flow because Android does not
 * support that combination consistently across supported API levels.
 */
internal class BiometricKeyVault(private val walletId: String) {
    init {
        require(walletId.matches(Regex("[A-Za-z0-9_-]{1,64}"))) {
            "Invalid wallet identifier"
        }
    }

    private val keyAlias = "$KEY_ALIAS_PREFIX.$walletId"

    fun canAuthenticate(activity: FragmentActivity): Int =
        BiometricManager.from(activity).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)

    @Throws(GeneralSecurityException::class)
    fun newEncryptionCipher(): Cipher = synchronized(KEYSTORE_LOCK) {
        try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
            cipher
        } catch (failure: GeneralSecurityException) {
            throw normalizeKeyFailure(failure)
        }
    }

    @Throws(GeneralSecurityException::class)
    fun newDecryptionCipher(iv: ByteArray): Cipher = synchronized(KEYSTORE_LOCK) {
        require(iv.size == GCM_IV_BYTES) { "Invalid AES-GCM IV" }
        try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getExistingKey(), GCMParameterSpec(128, iv))
            cipher
        } catch (failure: GeneralSecurityException) {
            throw normalizeKeyFailure(failure)
        }
    }

    /**
     * Android Keystore can surface permanent invalidation while retrieving a
     * key (as UnrecoverableKeyException), not only during Cipher.init().
     * Normalize both paths so callers preserve ciphertext and request recovery.
     */
    private fun normalizeKeyFailure(failure: GeneralSecurityException): GeneralSecurityException =
        normalizeBiometricKeyFailure(failure)

    /**
     * Shows a system-owned prompt and returns only the authenticated Cipher to
     * trusted native code. Callers must perform doFinal only after success.
     */
    fun authenticateCipher(
        activity: FragmentActivity,
        cipher: Cipher,
        title: String,
        subtitle: String,
        onAuthenticated: (Cipher) -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt {
        require(title.isNotBlank()) { "Biometric prompt title is required" }
        require(subtitle.isNotBlank()) { "Biometric prompt subtitle is required" }

        val executor: Executor = ContextCompat.getMainExecutor(activity)
        val prompt = BiometricPrompt(
            activity,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    val authenticatedCipher = result.cryptoObject?.cipher
                    if (authenticatedCipher == null) {
                        onError(
                            BiometricPrompt.ERROR_UNABLE_TO_PROCESS,
                            "Authenticated cipher was not returned"
                        )
                    } else {
                        onAuthenticated(authenticatedCipher)
                    }
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    onError(errorCode, errString)
                }

                override fun onAuthenticationFailed() {
                    onFailed()
                }
            }
        )
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle(subtitle)
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            .setNegativeButtonText("Cancel")
            .build()
        prompt.authenticate(info, BiometricPrompt.CryptoObject(cipher))
        return prompt
    }

    @Throws(GeneralSecurityException::class)
    fun deleteKey() = synchronized(KEYSTORE_LOCK) {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE)
        keyStore.load(null)
        if (keyStore.containsAlias(keyAlias)) keyStore.deleteEntry(keyAlias)
    }

    private fun getExistingKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE)
        keyStore.load(null)
        return keyStore.getKey(keyAlias, null) as? SecretKey
            ?: throw GeneralSecurityException("Biometric wallet key is missing; recovery is required")
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE)
        keyStore.load(null)
        (keyStore.getKey(keyAlias, null) as? SecretKey)?.let { return it }

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val builder = KeyGenParameterSpec.Builder(
            keyAlias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setKeySize(256)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .setUserAuthenticationRequired(true)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            builder.setUserAuthenticationParameters(
                0,
                KeyProperties.AUTH_BIOMETRIC_STRONG
            )
        } else {
            // -1 means authentication is required for every cryptographic operation.
            @Suppress("DEPRECATION")
            builder.setUserAuthenticationValidityDurationSeconds(-1)
        }

        generator.init(builder.build())
        return generator.generateKey()
    }

    private companion object {
        // Android Keystore alias creation, cipher initialization, and deletion
        // must not race across separate BiometricKeyVault instances in this process.
        val KEYSTORE_LOCK = Any()
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val KEY_ALIAS_PREFIX = "coinnova.wallet.biometric.v1"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val GCM_IV_BYTES = 12
    }
}


/** Shared, unit-testable classification for Android Keystore invalidation errors. */
internal fun normalizeBiometricKeyFailure(failure: GeneralSecurityException): GeneralSecurityException {
    var cause: Throwable? = failure
    while (cause != null) {
        if (cause is KeyPermanentlyInvalidatedException || cause is UnrecoverableKeyException) {
            return WalletKeyInvalidatedException(failure)
        }
        cause = cause.cause
    }
    return failure
}

package com.coinnova.wallet.security

import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity
import java.text.Normalizer
import java.util.Locale

/**
 * Native recovery import that stores the validated phrase only after strong
 * biometric approval. The caller receives only the public Ethereum address.
 *
 * This remains a test-stage integration: no signing API or WebView bridge is
 * exposed, and the biometric store must not be treated as a production wallet
 * until device testing, recovery UX, and independent security review complete.
 */
internal class BiometricWalletImport(
    private val store: BiometricSecretStore
) {
    fun beginImport(
        activity: FragmentActivity,
        recoveryPhrase: CharArray,
        onImported: (String) -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt {
        var secretBytes: ByteArray? = null
        try {
            require(recoveryPhrase.isNotEmpty()) { "Recovery phrase is empty" }
            val normalized = normalizePhrase(String(recoveryPhrase))
            require(NativeMnemonicDerivation.isValidMnemonic(normalized)) {
                "Recovery phrase checksum is invalid"
            }

            // Derive and retain only the public address outside the crypto callback.
            val address = NativeMnemonicDerivation.deriveEthereumAddress(normalized)
            secretBytes = normalized.toByteArray(Charsets.UTF_8)
            return store.beginSave(
                activity = activity,
                secret = secretBytes,
                onSaved = { onImported(address) },
                onError = onError,
                onFailed = onFailed
            )
        } finally {
            secretBytes?.fill(0)
            recoveryPhrase.fill('\u0000')
        }
    }

    private fun normalizePhrase(input: String): String {
        require(input.length in 1..512) { "Recovery phrase length is invalid" }
        val normalized = Normalizer.normalize(input, Normalizer.Form.NFKD)
            .trim()
            .lowercase(Locale.ROOT)
        val words = normalized.split(Regex("\\s+"))
        require(words.size in setOf(12, 15, 18, 21, 24) && words.none { it.isBlank() }) {
            "Recovery phrase word count is invalid"
        }
        return words.joinToString(" ")
    }
}

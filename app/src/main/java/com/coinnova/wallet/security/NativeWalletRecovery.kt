package com.coinnova.wallet.security

import java.io.IOException
import java.nio.charset.StandardCharsets
import java.security.GeneralSecurityException
import java.text.Normalizer
import java.util.Locale

/**
 * Native-only recovery phrase import for the initial Ethereum account.
 *
 * The phrase is validated and used to derive the public address before it is
 * encrypted into KeystoreVault. No phrase, seed, or private key is returned.
 * This first version intentionally supports the empty BIP-39 passphrase only;
 * passphrase-aware recovery needs a separately designed encrypted metadata format.
 */
internal class NativeWalletRecovery(private val vault: KeystoreVault) {

    /**
     * Imports a BIP-39 phrase and returns only its checksummed Ethereum address.
     *
     * Existing records are never silently overwritten. Setting replaceExisting
     * is an explicit native caller decision; callers must confirm replacement
     * with the user before passing true.
     */
    fun importEthereumPhrase(
        recoveryPhrase: CharArray,
        replaceExisting: Boolean = false
    ): String {
        try {
            require(recoveryPhrase.isNotEmpty()) { "Recovery phrase is empty" }
            val phraseString = String(recoveryPhrase)
            return importEthereumPhrase(phraseString, replaceExisting)
        } finally {
            recoveryPhrase.fill('\u0000')
        }
    }

    @Synchronized
    @Throws(IOException::class, GeneralSecurityException::class)
    fun importEthereumPhrase(
        recoveryPhrase: String,
        replaceExisting: Boolean = false
    ): String {
        val normalizedPhrase = normalizePhrase(recoveryPhrase)
        require(NativeMnemonicDerivation.isValidMnemonic(normalizedPhrase)) {
            "Recovery phrase is invalid"
        }

        require(replaceExisting || !vault.hasSecret()) {
            "A wallet is already stored; explicit replacement confirmation is required"
        }

        // Derive before persisting so malformed or unsupported input cannot
        // leave a wallet record behind. Only the public address leaves this API.
        val address = NativeMnemonicDerivation.deriveEthereumAddress(normalizedPhrase)
        val phraseBytes = normalizedPhrase.toByteArray(StandardCharsets.UTF_8)
        try {
            if (replaceExisting) {
                vault.saveSecret(phraseBytes)
            } else {
                // Re-check and write atomically across separate vault instances.
                // The earlier hasSecret() check is only a friendly fast-fail.
                vault.saveSecretIfAbsent(phraseBytes)
            }
        } finally {
            phraseBytes.fill(0)
        }
        return address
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

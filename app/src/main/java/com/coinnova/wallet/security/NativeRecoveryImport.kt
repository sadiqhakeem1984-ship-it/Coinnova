package com.coinnova.wallet.security

import java.io.File

/**
 * Native-only recovery phrase import.
 *
 * The phrase is validated and encrypted directly into the Android Keystore-backed
 * vault. Do not call this from a WebView/JavaScript bridge or log its input.
 */
internal class NativeRecoveryImport(noBackupDirectory: File) {
    private val vault = KeystoreVault(noBackupDirectory, PRIMARY_WALLET_ID)

    /**
     * Imports a BIP-39 phrase using the standard Ethereum account path.
     * Returns only the public address. Existing wallet ciphertext is never overwritten.
     *
     * BIP-39 optional passphrases are intentionally not accepted in this first UI flow.
     */
    @Synchronized
    fun importPhrase(phrase: String): String {
        require(NativeMnemonicDerivation.isValidMnemonic(phrase)) {
            "Recovery phrase is invalid. Check the words and checksum."
        }
        check(!vault.hasSecret()) {
            "A wallet is already stored on this device. Existing data was not changed."
        }

        val normalizedPhrase = phrase.trim().split(Regex("\\s+")).joinToString(" ")
        val publicAddress = NativeMnemonicDerivation.deriveEthereumAddress(normalizedPhrase)
        val secretBytes = normalizedPhrase.toByteArray(Charsets.UTF_8)
        try {
            vault.saveSecretIfAbsent(secretBytes)
        } finally {
            secretBytes.fill(0)
        }
        return publicAddress
    }

    private companion object {
        const val PRIMARY_WALLET_ID = "primary"
    }
}

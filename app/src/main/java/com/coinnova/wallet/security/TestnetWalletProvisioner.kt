package com.coinnova.wallet.security

import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity
import java.security.SecureRandom
import java.text.Normalizer
import java.util.Locale
import org.tron.trident.core.key.KeyPair
import org.web3j.crypto.MnemonicUtils

/**
 * Creates/restores two independent testnet wallets. Each wallet has its own
 * random BIP-39 phrase, Android-Keystore biometric key, and encrypted record.
 * This class is native-only; never expose its phrase or callbacks to WebView.
 */
internal class TestnetWalletProvisioner(
    private val ethereumStore: BiometricSecretStore,
    private val tronStore: BiometricSecretStore,
    private val random: SecureRandom = SecureRandom()
) {
    fun createEthereum(
        activity: FragmentActivity,
        onCreated: (address: String, recoveryPhrase: String) -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt = create(
        activity, ethereumStore, "m/44'/60'/0'/0/0",
        ::deriveEthereumAddress, onCreated, onError, onFailed
    )

    fun createTronNile(
        activity: FragmentActivity,
        onCreated: (address: String, recoveryPhrase: String) -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt = create(
        activity, tronStore, "m/44'/195'/0'/0/0",
        ::deriveTronAddress, onCreated, onError, onFailed
    )

    fun restoreEthereum(
        activity: FragmentActivity,
        phrase: CharArray,
        onRestored: (String) -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt = restore(
        activity, ethereumStore, phrase, "m/44'/60'/0'/0/0",
        ::deriveEthereumAddress, onRestored, onError, onFailed
    )

    fun restoreTronNile(
        activity: FragmentActivity,
        phrase: CharArray,
        onRestored: (String) -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt = restore(
        activity, tronStore, phrase, "m/44'/195'/0'/0/0",
        ::deriveTronAddress, onRestored, onError, onFailed
    )

    private fun create(
        activity: FragmentActivity,
        store: BiometricSecretStore,
        path: String,
        deriveAddress: (String, String) -> String,
        onCreated: (String, String) -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt {
        val entropy = ByteArray(16)
        random.nextBytes(entropy)
        val phrase = try {
            MnemonicUtils.generateMnemonic(entropy)
        } finally {
            entropy.fill(0)
        }
        return savePhrase(activity, store, phrase, path, deriveAddress, onCreated, onError, onFailed)
    }

    private fun restore(
        activity: FragmentActivity,
        store: BiometricSecretStore,
        phraseChars: CharArray,
        path: String,
        deriveAddress: (String, String) -> String,
        onRestored: (String) -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt {
        val phrase = try {
            normalizePhrase(String(phraseChars))
        } finally {
            phraseChars.fill('\\u0000')
        }
        require(MnemonicUtils.validateMnemonic(phrase)) { "Recovery phrase checksum is invalid" }
        val address = deriveAddress(phrase, path)
        val bytes = phrase.toByteArray(Charsets.UTF_8)
        return try {
            store.beginSave(
                activity, bytes,
                onSaved = { onRestored(address) },
                onError = onError,
                onFailed = onFailed
            )
        } finally {
            bytes.fill(0)
        }
    }

    private fun savePhrase(
        activity: FragmentActivity,
        store: BiometricSecretStore,
        phrase: String,
        path: String,
        deriveAddress: (String, String) -> String,
        onCreated: (String, String) -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt {
        val address = deriveAddress(phrase, path)
        val bytes = phrase.toByteArray(Charsets.UTF_8)
        return try {
            store.beginSave(
                activity, bytes,
                onSaved = { onCreated(address, phrase) },
                onError = onError,
                onFailed = onFailed
            )
        } finally {
            bytes.fill(0)
        }
    }

    private fun deriveEthereumAddress(phrase: String, path: String): String =
        NativeMnemonicDerivation.deriveEthereumAddress(phrase, derivationPath = path)

    private fun deriveTronAddress(phrase: String, path: String): String {
        val node = NativeMnemonicDerivation.deriveNode(phrase, derivationPath = path)
        val privateHex = node.privateKey.toString(16).padStart(64, '0')
        require(privateHex.length == 64) { "Derived TRON key is invalid" }
        return KeyPair(privateHex).toBase58CheckAddress()
    }

    private fun normalizePhrase(input: String): String {
        require(input.length in 1..512) { "Recovery phrase length is invalid" }
        val normalized = Normalizer.normalize(input, Normalizer.Form.NFKD)
            .trim().lowercase(Locale.ROOT)
        val words = normalized.split(Regex("\\s+"))
        require(words.size in setOf(12, 15, 18, 21, 24) && words.none { it.isBlank() }) {
            "A valid 12-word BIP-39 recovery phrase is required"
        }
        return words.joinToString(" ")
    }
}

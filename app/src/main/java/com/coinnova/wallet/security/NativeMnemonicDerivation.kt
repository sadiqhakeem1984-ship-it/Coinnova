package com.coinnova.wallet.security

import java.text.Normalizer
import java.util.Locale
import org.web3j.crypto.Bip32ECKeyPair
import org.web3j.crypto.MnemonicUtils
import org.web3j.crypto.Keys

/**
 * Native-only BIP-39/BIP-32 foundation.
 *
 * Keep this API inside trusted Android code. Never send mnemonic, passphrase,
 * seed bytes, or the returned private-key-bearing key pair to JavaScript/WebView.
 * Callers must persist secrets only through the native Keystore vault.
 */
internal object NativeMnemonicDerivation {
    private const val HARDENED_BIT = 0x80000000.toInt()
    private const val MAX_PATH_DEPTH = 10

    /** Validates BIP-39 word count and checksum without returning secret material. */
    fun isValidMnemonic(mnemonic: String): Boolean {
        val normalized = normalizeMnemonic(mnemonic) ?: return false
        return try {
            MnemonicUtils.validateMnemonic(normalized)
        } catch (_: IllegalArgumentException) {
            false
        }
    }

    /**
     * Derives a BIP-32 node for a canonical path such as m/44'/60'/0'/0/0.
     * The returned object contains private key material and must remain native-only.
     */
    fun deriveNode(
        mnemonic: String,
        passphrase: String = "",
        derivationPath: String = "m/44'/60'/0'/0/0"
    ): Bip32ECKeyPair {
        // Reject malformed paths before deriving or materializing any secret seed bytes.
        val parsedPath = parsePath(derivationPath)
        val seed = deriveSeed(mnemonic, passphrase)
        try {
            val master = Bip32ECKeyPair.generateKeyPair(seed)
            return Bip32ECKeyPair.deriveKeyPair(master, parsedPath)
        } finally {
            seed.fill(0)
        }
    }

    /**
     * Derives an Ethereum public address without returning a private-key-bearing
     * key pair to the caller. Keep this operation native-only.
     *
     * JVM BigInteger internals cannot be reliably zeroized; minimize key lifetime
     * and never log, serialize, or pass the derived node outside this module.
     */
    fun deriveEthereumAddress(
        mnemonic: String,
        passphrase: String = "",
        derivationPath: String = "m/44'/60'/0'/0/0"
    ): String {
        val node = deriveNode(mnemonic, passphrase, derivationPath)
        // Keys.getAddress(BigInteger) interprets its argument as a public key,
        // not a private scalar. Build the EC key pair first so the address is
        // derived from the corresponding uncompressed public key.
        val keyPair = org.web3j.crypto.ECKeyPair.create(node.privateKey)
        return Keys.toChecksumAddress(Keys.getAddress(keyPair))
    }

    /**
     * Returns sensitive BIP-39 seed bytes for trusted native callers only.
     * The caller must clear the returned array as soon as it is no longer needed.
     */
    internal fun deriveSeed(mnemonic: String, passphrase: String = ""): ByteArray {
        val normalized = normalizeMnemonic(mnemonic)
            ?: throw IllegalArgumentException("Recovery phrase format is invalid")
        require(MnemonicUtils.validateMnemonic(normalized)) {
            "Recovery phrase checksum is invalid"
        }
        val normalizedPassphrase = Normalizer.normalize(passphrase, Normalizer.Form.NFKD)
        return MnemonicUtils.generateSeed(normalized, normalizedPassphrase)
    }

    internal fun parsePath(path: String): IntArray {
        require(path.startsWith("m/")) { "Derivation path must start with m/" }
        val segments = path.substring(2).split('/')
        require(segments.isNotEmpty() && segments.size <= MAX_PATH_DEPTH) {
            "Derivation path depth is invalid"
        }
        return segments.map { segment ->
            val hardened = segment.endsWith("'")
            val numberText = if (hardened) segment.dropLast(1) else segment
            require(numberText.isNotEmpty() && numberText.all { it in '0'..'9' }) {
                "Derivation path component is invalid"
            }
            require(numberText == "0" || !numberText.startsWith('0')) {
                "Derivation path component is not canonical"
            }
            val index = numberText.toLongOrNull()
                ?: throw IllegalArgumentException("Derivation path component is out of range")
            require(index in 0..0x7fffffffL) { "Derivation path component is out of range" }
            val value = index.toInt()
            if (hardened) value or HARDENED_BIT else value
        }.toIntArray()
    }

    private fun normalizeMnemonic(mnemonic: String): String? {
        if (mnemonic.length !in 1..512) return null
        val normalized = Normalizer.normalize(mnemonic, Normalizer.Form.NFKD)
        val words = normalized.trim().lowercase(Locale.ROOT).split(Regex("\\s+"))
        if (words.size !in setOf(12, 15, 18, 21, 24)) return null
        if (words.any { it.isBlank() || it.length > 16 }) return null
        return words.joinToString(" ")
    }
}

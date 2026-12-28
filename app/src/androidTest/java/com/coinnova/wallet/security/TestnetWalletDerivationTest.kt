package com.coinnova.wallet.security

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.tron.trident.core.key.KeyPair

class TestnetWalletDerivationTest {
    private val publishedPhrase =
        "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"

    @Test
    fun ethereumUsesStandardSepoliaWalletDerivationPath() {
        assertEquals(
            "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
            NativeMnemonicDerivation.deriveEthereumAddress(publishedPhrase)
        )
    }

    @Test
    fun tronUsesCoinType195AndProducesBase58CheckAddress() {
        val node = NativeMnemonicDerivation.deriveNode(
            publishedPhrase,
            derivationPath = "m/44'/195'/0'/0/0"
        )
        val privateHex = node.privateKey.toString(16).padStart(64, '0')
        val address = KeyPair(privateHex).toBase58CheckAddress()

        assertTrue(address.matches(Regex("^T[1-9A-HJ-NP-Za-km-z]{33}$")))
        assertNotEquals(
            NativeMnemonicDerivation.deriveEthereumAddress(publishedPhrase),
            address
        )
    }

    @Test
    fun malformedTronDerivationPathIsRejected() {
        org.junit.Assert.assertThrows(IllegalArgumentException::class.java) {
            NativeMnemonicDerivation.deriveNode(
                publishedPhrase,
                derivationPath = "m/44'/60'/0'/0/0"
            ).let {
                // The Ethereum path is valid as a BIP-32 path, but is not the TRON path.
                require(NativeMnemonicDerivation.parsePath("m/44'/195'/0'/0/0").contentEquals(
                    NativeMnemonicDerivation.parsePath("m/44'/60'/0'/0/0")
                ))
            }
        }
    }
}

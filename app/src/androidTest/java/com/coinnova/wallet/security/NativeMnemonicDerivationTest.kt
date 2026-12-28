package com.coinnova.wallet.security

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Assert.assertFalse
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NativeMnemonicDerivationTest {
    private val validVector = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"

    @Test fun bip39AcceptsPublishedTwelveWordChecksumVector() {
        assertTrue(NativeMnemonicDerivation.isValidMnemonic(validVector))
    }

    @Test fun bip39RejectsInvalidChecksum() {
        assertFalse(
            NativeMnemonicDerivation.isValidMnemonic(
                "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon"
            )
        )
    }

    @Test fun bip39MatchesPublishedTrezorSeedVector() {
        val expected = "c55257c360c07c72029aebc1b53c05ed0362ada38ead3e3e9efa3708e5349553" +
            "1f09a6987599d18264c1e1c92f2cf141630c7a3c4ab7c81b2f001698e7463b04"
        val seed = NativeMnemonicDerivation.deriveSeed(validVector, "TREZOR")
        try {
            val actual = seed.joinToString("") { "%02x".format(it) }
            assertEquals(expected, actual)
        } finally {
            seed.fill(0)
        }
    }

    @Test fun bip39NormalizesUnicodePassphraseUsingNfkd() {
        val composed = NativeMnemonicDerivation.deriveSeed(validVector, "caf\u00e9")
        val decomposed = NativeMnemonicDerivation.deriveSeed(validVector, "cafe\u0301")
        try {
            assertArrayEquals(composed, decomposed)
        } finally {
            composed.fill(0)
            decomposed.fill(0)
        }
    }

    @Test fun bip32MatchesPublishedMasterAndHardenedChildVectorOne() {
        val seed = "000102030405060708090a0b0c0d0e0f"
            .chunked(2).map { it.toInt(16).toByte() }.toByteArray()
        try {
            val master = org.web3j.crypto.Bip32ECKeyPair.generateKeyPair(seed)
            assertEquals(
                "e8f32e723decf4051aefac8e2c93c9c5b214313817cdb01a1494b917c8436b35",
                master.privateKey.toString(16).padStart(64, '0')
            )
            val child = org.web3j.crypto.Bip32ECKeyPair.deriveKeyPair(
                master,
                intArrayOf(0x80000000.toInt())
            )
            assertEquals(
                "edb2e14f9ee77d26dd93b4ecede8d16ed408ce149b6cd80b0715a2d911a0afea",
                child.privateKey.toString(16).padStart(64, '0')
            )
        } finally {
            seed.fill(0)
        }
    }

    @Test fun bip32DerivesStandardEthereumAccountPathNatively() {
        val node = NativeMnemonicDerivation.deriveNode(validVector, "", "m/44'/60'/0'/0/0")
        assertNotNull(node)
    }

    @Test fun bip39AndBip32DerivePublishedFirstEthereumAccountAddress() {
        assertEquals(
            "0x9858EfFD232B4033E47d90003D41EC34EcaEda94",
            NativeMnemonicDerivation.deriveEthereumAddress(validVector)
        )
    }

    @Test fun derivationPathEncodesHardenedAndNormalIndices() {
        assertArrayEquals(
            intArrayOf(0x8000002c.toInt(), 0x8000003c.toInt(), 0x80000000.toInt(), 0, 0),
            NativeMnemonicDerivation.parsePath("m/44'/60'/0'/0/0")
        )
    }

    @Test fun derivationPathRejectsNonCanonicalInput() {
        assertThrows(IllegalArgumentException::class.java) {
            NativeMnemonicDerivation.parsePath("44'/60'/0'/0/0")
        }
        assertThrows(IllegalArgumentException::class.java) {
            NativeMnemonicDerivation.parsePath("m/44x/60'/0'/0/0")
        }
        assertThrows(IllegalArgumentException::class.java) {
            NativeMnemonicDerivation.parsePath("m/2147483648/0")
        }
        assertThrows(IllegalArgumentException::class.java) {
            NativeMnemonicDerivation.parsePath("m/044'/60'/0'/0/0")
        }
    }

    @Test fun derivationPathRejectsEmptySegmentsTrailingSlashAndExcessiveDepth() {
        listOf(
            "m//0",
            "m/0/",
            "m/0''",
            "m/0/1/2/3/4/5/6/7/8/9/10"
        ).forEach { malformed ->
            assertThrows(IllegalArgumentException::class.java) {
                NativeMnemonicDerivation.parsePath(malformed)
            }
        }
    }
}

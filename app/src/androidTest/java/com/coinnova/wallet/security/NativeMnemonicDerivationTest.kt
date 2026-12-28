package com.coinnova.wallet.security

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Assert.assertFalse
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

    @Test fun bip32DerivesStandardEthereumAccountPathNatively() {
        val node = NativeMnemonicDerivation.deriveNode(validVector, "", "m/44'/60'/0'/0/0")
        assertNotNull(node)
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
    }
}

package com.coinnova.wallet.security

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NativeWalletRecoveryTest {
    private val walletId = "native-recovery-import-test"
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val directory = File(context.noBackupFilesDir, "native-recovery-import-test").apply {
        mkdirs()
    }
    private val vault = KeystoreVault(directory, walletId)
    private val recovery = NativeWalletRecovery(vault)
    private val phrase = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"

    @After
    fun tearDown() {
        vault.deleteSecret()
        directory.deleteRecursively()
    }

    @Test
    fun importsValidPhraseAndReturnsOnlyExpectedPublicAddress() {
        val address = recovery.importEthereumPhrase(phrase)
        assertEquals("0x9858EfFD232B4033E47d90003D41EC34EcaEda94", address)
        assertTrue(vault.hasSecret())
    }

    @Test
    fun normalizesWhitespaceAndUnicodeBeforeValidationAndStorage() {
        val address = recovery.importEthereumPhrase("  ABANDON   abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about  ")
        assertEquals("0x9858EfFD232B4033E47d90003D41EC34EcaEda94", address)
        val stored = vault.loadSecret()
        try {
            assertEquals(phrase, stored?.toString(Charsets.UTF_8))
        } finally {
            stored?.fill(0)
        }
    }

    @Test
    fun rejectsInvalidChecksumWithoutCreatingVaultRecord() {
        val invalid = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon"
        assertThrows(IllegalArgumentException::class.java) {
            recovery.importEthereumPhrase(invalid)
        }
        assertFalse(vault.hasSecret())
    }

    @Test
    fun explicitReplaceFlagAllowsConfirmedReplacement() {
        recovery.importEthereumPhrase(phrase)
        val replacementPhrase = "legal winner thank year wave sausage worth useful legal winner thank yellow"
        val address = recovery.importEthereumPhrase(replacementPhrase, replaceExisting = true)
        assertTrue(address.matches(Regex("0x[0-9a-fA-F]{40}")))
        val stored = vault.loadSecret()
        try {
            assertEquals(replacementPhrase, stored?.toString(Charsets.UTF_8))
        } finally {
            stored?.fill(0)
        }
    }

    @Test
    fun charArrayInputIsClearedAfterSuccessfulImport() {
        val chars = phrase.toCharArray()
        recovery.importEthereumPhrase(chars)
        assertTrue(chars.all { it == '\u0000' })
        assertTrue(vault.hasSecret())
    }

    @Test
    fun charArrayInputIsClearedWhenValidationFails() {
        val chars = "not a valid recovery phrase".toCharArray()
        assertThrows(IllegalArgumentException::class.java) {
            recovery.importEthereumPhrase(chars)
        }
        assertTrue(chars.all { it == '\u0000' })
        assertFalse(vault.hasSecret())
    }

    @Test
    fun emptyCharArrayIsClearedWhenImportIsRejected() {
        val chars = charArrayOf()
        assertThrows(IllegalArgumentException::class.java) {
            recovery.importEthereumPhrase(chars)
        }
        assertTrue(chars.all { it == '\u0000' })
        assertFalse(vault.hasSecret())
    }

    @Test
    fun charArrayInputIsClearedWhenExistingWalletBlocksImport() {
        recovery.importEthereumPhrase(phrase)
        val rejectedPhrase = phrase.toCharArray()

        assertThrows(IllegalArgumentException::class.java) {
            recovery.importEthereumPhrase(rejectedPhrase)
        }

        assertTrue(rejectedPhrase.all { it == '\u0000' })
        assertTrue(vault.hasSecret())
    }

    @Test
    fun refusesToOverwriteExistingWalletWithoutExplicitConfirmation() {
        recovery.importEthereumPhrase(phrase)
        assertThrows(IllegalArgumentException::class.java) {
            recovery.importEthereumPhrase(phrase)
        }
        assertTrue(vault.hasSecret())
    }
    @Test
    fun handoffGivesWorkerAnIndependentCopyAndClearsActivityBuffer() {
        val handoff = SensitiveCharArrayHandoff()
        val activityBuffer = phrase.toCharArray()

        handoff.publish(activityBuffer)
        val workerBuffer = handoff.claim(activityBuffer)

        assertTrue(workerBuffer != null)
        assertTrue(activityBuffer.all { it == '\u0000' })
        assertEquals(phrase, workerBuffer?.concatToString())

        // Activity teardown must not mutate the buffer already owned by the worker.
        handoff.clear()
        assertEquals(phrase, workerBuffer?.concatToString())
        workerBuffer?.fill('\u0000')
    }

    @Test
    fun teardownBeforeWorkerClaimsPhraseClearsItAndPreventsClaim() {
        val handoff = SensitiveCharArrayHandoff()
        val activityBuffer = phrase.toCharArray()

        handoff.publish(activityBuffer)
        handoff.clear()

        assertTrue(activityBuffer.all { it == '\u0000' })
        assertEquals(null, handoff.claim(activityBuffer))
    }

}

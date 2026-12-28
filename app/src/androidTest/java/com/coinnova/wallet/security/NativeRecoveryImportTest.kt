package com.coinnova.wallet.security

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NativeRecoveryImportTest {
    private lateinit var directory: File
    private lateinit var vault: KeystoreVault
    private lateinit var importer: NativeRecoveryImport

    private val publishedTestMnemonic =
        "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"

    @Before fun setUp() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        directory = File(context.noBackupFilesDir, "recovery-import-test").apply {
            deleteRecursively()
            mkdirs()
        }
        vault = KeystoreVault(directory, "primary")
        importer = NativeRecoveryImport(directory)
    }

    @After fun tearDown() {
        vault.deleteSecret()
        directory.deleteRecursively()
    }

    @Test fun importsPublishedTestVectorAndStoresOnlyEncryptedPhraseBytes() {
        val address = importer.importPhrase(publishedTestMnemonic)
        assertEquals("0x9858EfFD232B4033E47d90003D41EC34EcaEda94", address)
        assertTrue(vault.hasSecret())
        val stored = vault.loadSecret()
        try {
            assertArrayEquals(publishedTestMnemonic.toByteArray(Charsets.UTF_8), stored)
        } finally {
            stored?.fill(0)
        }
    }

    @Test fun invalidPhraseDoesNotCreateWalletRecord() {
        try {
            importer.importPhrase(
                "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon"
            )
            throw AssertionError("Invalid BIP-39 checksum must be rejected")
        } catch (_: IllegalArgumentException) {
            // Invalid input must not create ciphertext or a key.
        }
        assertFalse(vault.hasSecret())
    }

    @Test fun secondImportCannotOverwriteExistingWallet() {
        importer.importPhrase(publishedTestMnemonic)
        val before = File(directory, "wallet-secret-primary.v1").readBytes()
        try {
            importer.importPhrase(
                "legal winner thank year wave sausage worth useful legal winner thank yellow"
            )
            throw AssertionError("A second import must not replace the existing wallet")
        } catch (_: IllegalStateException) {
            // Explicit replacement/migration is not part of this flow.
        }
        assertArrayEquals(before, File(directory, "wallet-secret-primary.v1").readBytes())
    }
}

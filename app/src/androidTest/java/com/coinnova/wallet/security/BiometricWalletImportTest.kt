package com.coinnova.wallet.security

import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.coinnova.wallet.MainActivity
import java.io.File
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class BiometricWalletImportTest {
    private val walletId = "biometric-wallet-import-test"
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val directory = File(context.noBackupFilesDir, "biometric-wallet-import-test").apply {
        deleteRecursively()
        mkdirs()
    }
    private val store = BiometricSecretStore(directory, walletId)
    private val importer = BiometricWalletImport(store)
    private val validTestPhrase =
        "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"

    @After
    fun tearDown() {
        store.delete()
        directory.deleteRecursively()
    }

    @Test
    fun rejectsInvalidChecksumAndClearsCallerBufferBeforeAnyPrompt() {
        val phrase = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon"
            .toCharArray()

        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { activity ->
                assertThrows(IllegalArgumentException::class.java) {
                    importer.beginImport(
                        activity,
                        phrase,
                        onImported = { throw AssertionError("Invalid phrase must not import") },
                        onError = { _, _ -> },
                        onFailed = {}
                    )
                }
            }
        }

        assertTrue(phrase.all { it == '\\u0000' })
        assertFalse(File(directory, "biometric-wallet-$walletId.v1").exists())
    }

    @Test
    fun refusesToOverwriteExistingBiometricWalletAndPreservesCiphertext() {
        val file = File(directory, "biometric-wallet-$walletId.v1")
        val existing = ByteArray(1 + 12 + 16).apply { this[0] = 1 }
        file.writeBytes(existing)
        val phrase = validTestPhrase.toCharArray()

        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            scenario.onActivity { activity ->
                assertThrows(IllegalStateException::class.java) {
                    importer.beginImport(
                        activity,
                        phrase,
                        onImported = { throw AssertionError("Existing wallet must not be replaced") },
                        onError = { _, _ -> },
                        onFailed = {}
                    )
                }
            }
        }

        assertTrue(phrase.all { it == '\\u0000' })
        assertArrayEquals(existing, file.readBytes())
    }
}

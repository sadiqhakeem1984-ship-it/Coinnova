package com.coinnova.wallet.security

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class KeystoreVaultTest {
    private lateinit var directory: File
    private lateinit var vault: KeystoreVault

    @Before fun setUp() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        directory = File(context.noBackupFilesDir, "vault-test").apply {
            deleteRecursively()
            mkdirs()
        }
        vault = KeystoreVault(directory)
    }

    @After fun tearDown() {
        vault.deleteSecret()
        directory.deleteRecursively()
    }

    @Test fun savesAndRestoresSecretWithoutChangingBytes() {
        val expected = ByteArray(32) { (it + 1).toByte() }
        vault.saveSecret(expected)
        assertArrayEquals(expected, vault.loadSecret())
    }

    @Test fun missingSecretReturnsNull() {
        assertNull(vault.loadSecret())
    }

    @Test fun deleteRemovesSecretAndKey() {
        vault.saveSecret(byteArrayOf(1, 2, 3, 4))
        vault.deleteSecret()
        assertNull(vault.loadSecret())
    }
}

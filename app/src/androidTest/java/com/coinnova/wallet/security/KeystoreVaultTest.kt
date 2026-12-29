package com.coinnova.wallet.security

import androidx.test.ext.junit.runners.AndroidJUnit4
import android.util.AtomicFile
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.security.KeyStore
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class KeystoreVaultTest {
    private lateinit var directory: File
    private lateinit var vault: KeystoreVault

    private fun writeAtomically(target: File, bytes: ByteArray) {
        val atomic = AtomicFile(target)
        var output: java.io.FileOutputStream? = null
        try {
            output = atomic.startWrite()
            output.write(bytes)
            output.fd.sync()
            atomic.finishWrite(output)
        } catch (failure: Exception) {
            if (output != null) atomic.failWrite(output)
            throw failure
        }
    }

    @Before fun setUp() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        directory = File(context.noBackupFilesDir, "vault-test").apply {
            deleteRecursively()
            mkdirs()
        }
        vault = KeystoreVault(directory, "test-wallet")
    }

    @After fun tearDown() {
        vault.deleteSecret()
        directory.deleteRecursively()
    }

    @Test fun saveIfAbsentNeverOverwritesAnExistingWalletRecord() {
        val original = byteArrayOf(3, 1, 4, 1, 5)
        vault.saveSecretIfAbsent(original)
        val encryptedBefore = File(directory, "wallet-secret-test-wallet.v1").readBytes()

        try {
            vault.saveSecretIfAbsent(byteArrayOf(9, 9, 9))
            throw AssertionError("Existing wallet data must not be overwritten")
        } catch (_: IllegalStateException) {
            // Import is fail-closed when a wallet record already exists.
        }

        assertArrayEquals(encryptedBefore, File(directory, "wallet-secret-test-wallet.v1").readBytes())
        assertArrayEquals(original, vault.loadSecret())
    }

    @Test fun separateVaultInstancesCannotOverwriteAnExistingWallet() {
        val firstVault = KeystoreVault(directory, "test-wallet")
        val secondVault = KeystoreVault(directory, "test-wallet")
        val original = byteArrayOf(6, 2, 6, 4)
        firstVault.saveSecretIfAbsent(original)

        try {
            secondVault.saveSecretIfAbsent(byteArrayOf(1, 1, 1))
            throw AssertionError("A second vault instance must not overwrite an existing wallet")
        } catch (_: IllegalStateException) {
            // The process-wide write lock protects the check-and-write operation.
        }

        assertArrayEquals(original, vault.loadSecret())
    }

    @Test fun replacementWriteFromAnotherVaultInstanceIsVisibleToOriginalVault() {
        val replacementVault = KeystoreVault(directory, "test-wallet")
        val original = byteArrayOf(1, 3, 3, 7)
        val replacement = byteArrayOf(2, 4, 6, 8)
        vault.saveSecret(original)

        replacementVault.saveSecret(replacement)

        assertArrayEquals(replacement, vault.loadSecret())
    }

    @Test fun deletionFromSeparateVaultInstanceRemovesSharedWallet() {
        val deletingVault = KeystoreVault(directory, "test-wallet")
        vault.saveSecret(byteArrayOf(4, 2, 4, 2))

        deletingVault.deleteSecret()

        assertNull(vault.loadSecret())
    }

    @Test fun concurrentReadsAndWritesAcrossVaultInstancesRemainConsistent() {
        val writerVault = KeystoreVault(directory, "test-wallet")
        val first = byteArrayOf(1, 2, 3, 4)
        val second = byteArrayOf(5, 6, 7, 8)
        vault.saveSecret(first)

        val start = CountDownLatch(1)
        val executor = Executors.newFixedThreadPool(2)
        try {
            val writer = executor.submit {
                assertTrue(start.await(5, TimeUnit.SECONDS))
                repeat(30) { index ->
                    writerVault.saveSecret(if (index % 2 == 0) second else first)
                }
            }
            val reader = executor.submit {
                assertTrue(start.await(5, TimeUnit.SECONDS))
                repeat(30) {
                    val loaded = vault.loadSecret()
                    assertTrue(
                        "A read must return one complete committed value",
                        loaded != null && (loaded.contentEquals(first) || loaded.contentEquals(second))
                    )
                }
            }

            start.countDown()
            writer.get(120, TimeUnit.SECONDS)
            reader.get(120, TimeUnit.SECONDS)
        } finally {
            executor.shutdownNow()
        }
    }

    @Test fun savesAndRestoresSecretWithoutChangingBytes() {
        val expected = ByteArray(32) { (it + 1).toByte() }
        vault.saveSecret(expected)
        assertArrayEquals(expected, vault.loadSecret())
    }

    @Test fun modifiedCiphertextIsRejected() {
        vault.saveSecret(byteArrayOf(9, 8, 7, 6))
        val payloadFile = File(directory, "wallet-secret-test-wallet.v1")
        val tampered = payloadFile.readBytes()
        tampered[tampered.lastIndex] = (tampered.last().toInt() xor 0x01).toByte()
        writeAtomically(payloadFile, tampered)

        try {
            vault.loadSecret()
            throw AssertionError("Tampered ciphertext must not decrypt")
        } catch (_: javax.crypto.AEADBadTagException) {
            // AES-GCM authentication correctly rejects modified ciphertext.
        }
    }

    @Test fun eachEncryptionUsesANewGcmIv() {
        vault.saveSecret(byteArrayOf(1, 2, 3))
        val first = File(directory, "wallet-secret-test-wallet.v1").readBytes().copyOfRange(1, 13)
        vault.saveSecret(byteArrayOf(4, 5, 6))
        val second = File(directory, "wallet-secret-test-wallet.v1").readBytes().copyOfRange(1, 13)
        org.junit.Assert.assertFalse(first.contentEquals(second))
    }

    @Test fun ciphertextCannotBeMovedToAnotherWalletRecord() {
        vault.saveSecret(byteArrayOf(2, 4, 6, 8))
        val original = File(directory, "wallet-secret-test-wallet.v1")
        val swapped = File(directory, "wallet-secret-other-wallet.v1")
        original.copyTo(swapped, overwrite = true)
        val otherWallet = KeystoreVault(directory, "other-wallet")
        try {
            otherWallet.loadSecret()
            throw AssertionError("Wallet-bound ciphertext must not decrypt under another wallet ID")
        } catch (_: java.security.GeneralSecurityException) {
            // The second wallet has a different non-exportable Keystore key.
        } finally {
            otherWallet.deleteSecret()
            swapped.delete()
        }
    }

    @Test fun truncatedVaultIsRejected() {
        vault.saveSecret(byteArrayOf(1, 2, 3))
        writeAtomically(File(directory, "wallet-secret-test-wallet.v1"), byteArrayOf(1, 2))
        try {
            vault.loadSecret()
            throw AssertionError("Truncated vault must be rejected")
        } catch (_: IllegalArgumentException) {
            // Reject malformed envelopes before attempting decryption.
        }
    }

    @Test fun oversizedSecretIsRejected() {
        try {
            vault.saveSecret(ByteArray(16 * 1024 + 1))
            throw AssertionError("Oversized secret must be rejected")
        } catch (_: IllegalArgumentException) {
            // Enforce a strict upper bound before encryption.
        }
    }

    @Test fun invalidWalletIdentifierIsRejected() {
        try {
            KeystoreVault(directory, "../escape")
            throw AssertionError("Path-like wallet identifier must be rejected")
        } catch (_: IllegalArgumentException) {
            // Wallet identifiers cannot become path traversal input.
        }
    }

    @Test fun oversizedVaultFileIsRejectedBeforeRead() {
        writeAtomically(File(directory, "wallet-secret-test-wallet.v1"), ByteArray(16 * 1024 + 64))
        try {
            vault.loadSecret()
            throw AssertionError("Oversized envelope must be rejected")
        } catch (_: IllegalArgumentException) {
            // Reject oversized on-disk data before allocating a read buffer.
        }
    }

    @Test fun unknownEnvelopeVersionIsRejected() {
        vault.saveSecret(byteArrayOf(5, 4, 3, 2, 1))
        val payloadFile = File(directory, "wallet-secret-test-wallet.v1")
        val payload = payloadFile.readBytes()
        payload[0] = 2
        writeAtomically(payloadFile, payload)
        try {
            vault.loadSecret()
            throw AssertionError("Unknown envelope versions must be rejected")
        } catch (_: IllegalArgumentException) {
            // Versioned storage must fail closed for unknown formats.
        }
    }

    @Test fun emptySecretIsRejected() {
        try {
            vault.saveSecret(byteArrayOf())
            throw AssertionError("Empty secret must not be stored")
        } catch (_: IllegalArgumentException) {
            // Empty secret payloads are never valid wallet secrets.
        }
    }

    @Test fun missingSecretReturnsNull() {
        assertNull(vault.loadSecret())
    }

    @Test fun missingDeviceKeyPreservesEncryptedWalletForRecovery() {
        vault.saveSecret(byteArrayOf(7, 7, 1, 9))
        val payloadFile = File(directory, "wallet-secret-test-wallet.v1")
        val encryptedBefore = payloadFile.readBytes()

        val keyStore = KeyStore.getInstance("AndroidKeyStore")
        keyStore.load(null)
        keyStore.deleteEntry("coinnova.wallet.secret.v1.test-wallet")
        keyStore.load(null)
        assertFalse("The test must actually remove the Android Keystore alias", keyStore.containsAlias("coinnova.wallet.secret.v1.test-wallet"))

        try {
            vault.loadSecret()
            throw AssertionError("A missing device key must never silently create a replacement key")
        } catch (_: java.security.GeneralSecurityException) {
            // Recovery is required; do not replace the missing device key automatically.
        }

        org.junit.Assert.assertTrue("Encrypted wallet record must remain available for recovery", payloadFile.exists())
        assertArrayEquals(encryptedBefore, payloadFile.readBytes())
    }

    @Test fun deleteRemovesSecretAndKey() {
        vault.saveSecret(byteArrayOf(1, 2, 3, 4))
        vault.deleteSecret()
        assertNull(vault.loadSecret())
    }
}

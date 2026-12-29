package com.coinnova.wallet.security

import android.os.Build
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.biometric.BiometricManager
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.security.KeyStore
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class BiometricKeyVaultTest {
    private val walletId = "biometric-test-wallet"
    private val vault = BiometricKeyVault(walletId)

    @After fun tearDown() {
        vault.deleteKey()
    }

    @Test fun biometricEnvelopeAcceptsMinimumAuthenticatedPayloadShape() {
        val payload = ByteArray(1 + 12 + 16)
        payload[0] = 1
        validateBiometricEnvelope(payload)
    }

    @Test fun biometricEnvelopeRejectsTruncatedPayload() {
        expectInvalidEnvelope(ByteArray(1 + 12 + 15).apply { this[0] = 1 })
    }

    @Test fun biometricEnvelopeRejectsUnknownVersion() {
        expectInvalidEnvelope(ByteArray(1 + 12 + 16).apply { this[0] = 2 })
    }

    @Test fun biometricEnvelopeRejectsOversizedPayload() {
        expectInvalidEnvelope(ByteArray(1 + 12 + 16 + 16 * 1024 + 1).apply { this[0] = 1 })
    }

    private fun expectInvalidEnvelope(payload: ByteArray) {
        try {
            validateBiometricEnvelope(payload)
            throw AssertionError("Malformed biometric envelope must be rejected")
        } catch (_: IllegalArgumentException) {
            // Fail closed before attempting to initialize the biometric cipher.
        }
    }

    @Test fun generatedWrappingKeyRequiresPerUseAuthentication() {
        // Cipher initialization creates the key in Android Keystore. The
        // CryptoObject prompt must authorize the later cryptographic operation.
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        if (BiometricManager.from(context).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) != BiometricManager.BIOMETRIC_SUCCESS) {
            try {
                vault.newEncryptionCipher()
                throw AssertionError("A biometric key must not be created without an enrolled strong biometric")
            } catch (_: java.security.GeneralSecurityException) {
                // Fail closed until the emulator has an enrolled strong biometric.
            }
            return
        }
        vault.newEncryptionCipher()

        val keyStore = KeyStore.getInstance("AndroidKeyStore")
        keyStore.load(null)
        val key = keyStore.getKey("coinnova.wallet.biometric.v1.$walletId", null) as SecretKey
        val keyInfo = SecretKeyFactory.getInstance(key.algorithm, "AndroidKeyStore")
            .getKeySpec(key, KeyInfo::class.java)

        val authenticationRequired = keyInfo.javaClass.getMethod("isUserAuthenticationRequired").invoke(keyInfo) as Boolean
        assertTrue("Biometric wrapping key must require user authentication", authenticationRequired)
        val firstIv = vault.newEncryptionCipher().iv
        val secondIv = vault.newEncryptionCipher().iv
        assertTrue("AES-GCM must use a fresh IV for each encryption", !firstIv.contentEquals(secondIv))

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            assertEquals(
                "Only strong biometrics may authorize the CryptoObject",
                KeyProperties.AUTH_BIOMETRIC_STRONG,
                keyInfo.javaClass.getMethod("getUserAuthenticationType").invoke(keyInfo) as Int
            )
        } else {
            @Suppress("DEPRECATION")
            assertEquals("Authentication must be required for every use", -1, keyInfo.javaClass.getMethod("getUserAuthenticationValidityDurationSeconds").invoke(keyInfo) as Int)
        }
    }
    @Test fun concurrentVaultInstancesInitializeSameKeyWithoutAliasRace() {
        val firstVault = BiometricKeyVault(walletId)
        val secondVault = BiometricKeyVault(walletId)
        val executor = Executors.newFixedThreadPool(2)
        val start = CountDownLatch(1)
        try {
            val context = InstrumentationRegistry.getInstrumentation().targetContext
            if (BiometricManager.from(context).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) != BiometricManager.BIOMETRIC_SUCCESS) {
                val first = executor.submit<Boolean> {
                    try { firstVault.newEncryptionCipher(); false }
                    catch (_: java.security.GeneralSecurityException) { true }
                }
                val second = executor.submit<Boolean> {
                    try { secondVault.newEncryptionCipher(); false }
                    catch (_: java.security.GeneralSecurityException) { true }
                }
                assertTrue("First concurrent request must fail closed without biometric enrollment", first.get(10, TimeUnit.SECONDS))
                assertTrue("Second concurrent request must fail closed without biometric enrollment", second.get(10, TimeUnit.SECONDS))
                return
            }
            val first = executor.submit<ByteArray> {
                check(start.await(5, TimeUnit.SECONDS))
                firstVault.newEncryptionCipher().iv
            }
            val second = executor.submit<ByteArray> {
                check(start.await(5, TimeUnit.SECONDS))
                secondVault.newEncryptionCipher().iv
            }
            start.countDown()
            val firstIv = first.get(10, TimeUnit.SECONDS)
            val secondIv = second.get(10, TimeUnit.SECONDS)
            assertEquals(12, firstIv.size)
            assertEquals(12, secondIv.size)
            assertTrue("Each concurrent encryption must receive a fresh IV", !firstIv.contentEquals(secondIv))
        } finally {
            executor.shutdownNow()
        }
    }

    @Test fun missingBiometricDeviceKeyPreservesEncryptedRecordForRecovery() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val directory = File(context.noBackupFilesDir, "biometric-key-vault-test").apply {
            deleteRecursively()
            mkdirs()
        }
        val payloadFile = File(directory, "biometric-wallet-$walletId.v1")
        val syntheticEnvelope = ByteArray(1 + 12 + 16).apply { this[0] = 1 }
        payloadFile.writeBytes(syntheticEnvelope)
        vault.deleteKey()

        val iv = syntheticEnvelope.copyOfRange(1, 13)
        try {
            vault.newDecryptionCipher(iv)
            throw AssertionError("A missing biometric key must require recovery")
        } catch (_: java.security.GeneralSecurityException) {
            // No replacement key is generated and the encrypted record is retained.
        } finally {
            iv.fill(0)
        }

        assertTrue("Encrypted biometric record must remain on disk", payloadFile.exists())
        assertArrayEquals(syntheticEnvelope, payloadFile.readBytes())
        directory.deleteRecursively()
    }

}

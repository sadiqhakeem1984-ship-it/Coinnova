package com.coinnova.wallet.security

import android.os.Build
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.security.KeyStore
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import org.junit.After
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

    @Test fun generatedWrappingKeyRequiresPerUseAuthentication() {
        // Cipher initialization creates the key in Android Keystore. The
        // CryptoObject prompt must authorize the later cryptographic operation.
        vault.newEncryptionCipher()

        val keyStore = KeyStore.getInstance("AndroidKeyStore")
        keyStore.load(null)
        val key = keyStore.getKey("coinnova.wallet.biometric.v1.$walletId", null) as SecretKey
        val keyInfo = SecretKeyFactory.getInstance(key.algorithm, "AndroidKeyStore")
            .getKeySpec(key, KeyInfo::class.java)

        assertTrue("Biometric wrapping key must require user authentication", keyInfo.isUserAuthenticationRequired)
        assertTrue("AES-GCM IVs must be randomized", keyInfo.isRandomizedEncryptionRequired)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            assertEquals(
                "Only strong biometrics may authorize the CryptoObject",
                KeyProperties.AUTH_BIOMETRIC_STRONG,
                keyInfo.userAuthenticationType
            )
        } else {
            @Suppress("DEPRECATION")
            assertEquals("Authentication must be required for every use", -1, keyInfo.userAuthenticationValidityDurationSeconds)
        }
    }
}

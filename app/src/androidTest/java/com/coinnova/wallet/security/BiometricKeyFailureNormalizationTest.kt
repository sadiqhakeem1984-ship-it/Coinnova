package com.coinnova.wallet.security

import android.security.keystore.KeyPermanentlyInvalidatedException
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.security.GeneralSecurityException
import java.security.UnrecoverableKeyException
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class BiometricKeyFailureNormalizationTest {
    @Test fun wrapsNestedPermanentlyInvalidatedKeyFailure() {
        val original = GeneralSecurityException(
            "Keystore retrieval failed",
            IllegalStateException("provider wrapper", KeyPermanentlyInvalidatedException("invalidated"))
        )
        val normalized = normalizeBiometricKeyFailure(original)
        assertTrue(normalized is WalletKeyInvalidatedException)
        assertSame(original, normalized.cause)
    }

    @Test fun wrapsNestedUnrecoverableKeyFailure() {
        val original = GeneralSecurityException(
            "Keystore retrieval failed",
            UnrecoverableKeyException("key cannot be recovered")
        )
        val normalized = normalizeBiometricKeyFailure(original)
        assertTrue(normalized is WalletKeyInvalidatedException)
        assertSame(original, normalized.cause)
    }

    @Test fun preservesUnrelatedSecurityFailures() {
        val original = GeneralSecurityException("provider unavailable")
        assertSame(original, normalizeBiometricKeyFailure(original))
    }
}

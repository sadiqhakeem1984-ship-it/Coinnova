package com.coinnova.wallet.security

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class TronNileTransferPolicyTest {
    private val sender = "TJRabPrwbZy45sbavfcjinPJC18kjpRTv8"
    private val recipient = "TK5z4Q2gY2s2s1fZ1QJp4aQ1vM2pV7mZ9x"

    @Test fun acceptsPositiveSunAmountAndReturnsTypedIntent() {
        val intent = TronNileTransferPolicy.validate(sender, recipient, 1_000_000L)
        assertEquals(sender, intent.senderAddress)
        assertEquals(recipient, intent.recipientAddress)
        assertEquals(1_000_000L, intent.amountSun)
    }

    @Test fun rejectsMalformedAddressesAndSelfTransfer() {
        assertThrows(IllegalArgumentException::class.java) {
            TronNileTransferPolicy.validate("not-an-address", recipient, 1L)
        }
        assertThrows(IllegalArgumentException::class.java) {
            TronNileTransferPolicy.validate(sender, sender, 1L)
        }
    }

    @Test fun rejectsZeroNegativeAndExcessiveAmount() {
        for (amount in listOf(0L, -1L, 1_000_000_000_000_001L)) {
            assertThrows(IllegalArgumentException::class.java) {
                TronNileTransferPolicy.validate(sender, recipient, amount)
            }
        }
    }
}

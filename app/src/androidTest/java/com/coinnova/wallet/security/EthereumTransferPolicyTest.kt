package com.coinnova.wallet.security

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.math.BigInteger

class EthereumTransferPolicyTest {
    private fun intent(
        chainId: Long = 11155111L,
        gasPrice: BigInteger = BigInteger("2000000000"),
        gasLimit: BigInteger = BigInteger("21000"),
        value: BigInteger = BigInteger("1000000000000000")
    ) = EthereumTransferIntent(
        chainId = chainId,
        sender = "0x1111111111111111111111111111111111111111",
        recipient = "0x2222222222222222222222222222222222222222",
        nonce = BigInteger.ZERO,
        gasPriceWei = gasPrice,
        gasLimit = gasLimit,
        valueWei = value
    )

    @Test fun acceptsOnlyTypedNativeTransferWithinPolicy() {
        val validated = EthereumTransferPolicy.validate(intent())
        assertTrue(validated.sender.startsWith("0x"))
        assertTrue(validated.recipient.startsWith("0x"))
    }

    @Test fun rejectsUnsupportedChain() {
        assertThrows(IllegalArgumentException::class.java) {
            EthereumTransferPolicy.validate(intent(chainId = 56L))
        }
    }

    @Test fun rejectsExcessiveGasPriceAndNonstandardGasLimit() {
        assertThrows(IllegalArgumentException::class.java) {
            EthereumTransferPolicy.validate(intent(gasPrice = BigInteger("500000000001")))
        }
        assertThrows(IllegalArgumentException::class.java) {
            EthereumTransferPolicy.validate(intent(gasLimit = BigInteger("50000")))
        }
    }

    @Test fun rejectsZeroValueAndSelfTransfer() {
        assertThrows(IllegalArgumentException::class.java) {
            EthereumTransferPolicy.validate(intent(value = BigInteger.ZERO))
        }
        val self = intent().copy(recipient = "0x1111111111111111111111111111111111111111")
        assertThrows(IllegalArgumentException::class.java) {
            EthereumTransferPolicy.validate(self)
        }
    }

    @Test fun approvalIsBoundToExactIntentAndCanBeUsedOnlyOnce() {
        val approved = intent()
        val approval = TransactionReviewApproval.afterNativeUserConfirmation(approved)
        val digest = EthereumTransferPolicy.digest(EthereumTransferPolicy.validate(approved))
        assertTrue(approval.consume(digest))
        assertFalse(approval.consume(digest))

        val alteredApproval = TransactionReviewApproval.afterNativeUserConfirmation(approved)
        val changed = approved.copy(recipient = "0x3333333333333333333333333333333333333333")
        val changedDigest = EthereumTransferPolicy.digest(EthereumTransferPolicy.validate(changed))
        assertFalse(alteredApproval.consume(changedDigest))
    }

    @Test fun digestDoesNotChangeForEquivalentHexAddressCase() {
        val lower = intent()
        val upper = lower.copy(sender = lower.sender.uppercase().replace("0X", "0x"))
        assertArrayEquals(
            EthereumTransferPolicy.digest(EthereumTransferPolicy.validate(lower)),
            EthereumTransferPolicy.digest(EthereumTransferPolicy.validate(upper))
        )
    }
}

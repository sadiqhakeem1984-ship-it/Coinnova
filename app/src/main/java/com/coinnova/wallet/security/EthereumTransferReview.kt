package com.coinnova.wallet.security

import android.app.AlertDialog
import androidx.fragment.app.FragmentActivity
import java.math.BigDecimal
import java.math.BigInteger
import java.math.RoundingMode

/**
 * Native transaction review. It renders the exact validated intent and creates
 * the one-shot approval only after the user presses the explicit confirmation
 * button. Never expose this API or its approval token to WebView/JavaScript.
 */
internal object EthereumTransferReview {
    fun show(
        activity: FragmentActivity,
        intent: EthereumTransferIntent,
        onConfirmed: (EthereumTransferIntent, TransactionReviewApproval) -> Unit,
        onCancelled: () -> Unit
    ) {
        val validated = EthereumTransferPolicy.validate(intent)
        val network = when (validated.chainId) {
            1L -> "Ethereum Mainnet"
            11155111L -> "Ethereum Sepolia (testnet)"
            else -> error("Unsupported network")
        }
        val amount = BigDecimal(validated.valueWei).movePointLeft(18)
            .stripTrailingZeros().toPlainString()
        val fee = validated.gasPriceWei.multiply(validated.gasLimit)
        val feeEth = BigDecimal(fee).movePointLeft(18)
            .setScale(8, RoundingMode.UP).stripTrailingZeros().toPlainString()
        val details = """
            Network: $network
            From: ${validated.sender}
            To: ${validated.recipient}
            Asset: ETH
            Amount: $amount ETH
            Max network fee: $feeEth ETH
            Nonce: ${validated.nonce}
            
            Only confirm if every detail matches your intended transfer.
        """.trimIndent()

        AlertDialog.Builder(activity)
            .setTitle("Review Ethereum transfer")
            .setMessage(details)
            .setNegativeButton("Cancel") { _, _ -> onCancelled() }
            .setPositiveButton("Confirm and authenticate") { _, _ ->
                // Approval is digest-bound to this exact validated intent.
                onConfirmed(validated, TransactionReviewApproval.afterNativeUserConfirmation(validated))
            }
            .setOnCancelListener { onCancelled() }
            .show()
    }
}

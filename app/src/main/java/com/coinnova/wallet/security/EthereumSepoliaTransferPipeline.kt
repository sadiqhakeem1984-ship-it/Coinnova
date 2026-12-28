package com.coinnova.wallet.security

import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity

/**
 * Native-only orchestration from reviewed Sepolia intent through biometric
 * signing and HTTPS broadcast. The UI receives only a submitted transaction
 * hash or a sanitized error; no key or mnemonic leaves the security module.
 */
internal class EthereumSepoliaTransferPipeline(
    private val signer: BiometricEthereumTransactionSigner,
    private val broadcaster: EthereumSepoliaBroadcaster
) {
    fun reviewSignAndBroadcast(
        activity: FragmentActivity,
        intent: EthereumTransferIntent,
        onSubmitted: (String) -> Unit,
        onError: (String) -> Unit,
        onBiometricFailed: () -> Unit
    ): Unit {
        require(intent.chainId == 11155111L) { "Only Sepolia testnet transfers are enabled in this pipeline" }
        EthereumTransferReview.show(
            activity = activity,
            intent = intent,
            onConfirmed = { reviewedIntent, approval ->
                try {
                    signer.beginSign(
                        activity = activity,
                        intent = reviewedIntent,
                        approval = approval,
                        onSigned = { signedBytes ->
                            try {
                                broadcaster.broadcast(
                                    chainId = reviewedIntent.chainId,
                                    signedTransaction = signedBytes,
                                    onResult = onSubmitted,
                                    onError = onError
                                )
                            } catch (failure: Exception) {
                                onError(failure.message ?: "Sepolia broadcast could not start")
                            } finally {
                                signedBytes.fill(0)
                            }
                        },
                        onError = { _, message -> onError(message.toString()) },
                        onFailed = onBiometricFailed
                    )
                } catch (failure: Exception) {
                    onError(failure.message ?: "Transaction signing could not start")
                }
            },
            onCancelled = { onError("Transaction cancelled by user") }
        )
    }
}

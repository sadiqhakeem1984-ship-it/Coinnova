package com.coinnova.wallet.security

import android.app.AlertDialog
import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity
import java.math.BigInteger
import java.security.MessageDigest
import java.util.concurrent.Executor
import java.util.concurrent.atomic.AtomicBoolean
import org.tron.trident.core.ApiWrapper
import org.tron.trident.core.ApiWrapperBuilder
import org.tron.trident.core.key.KeyPair
import org.tron.trident.proto.Chain
import org.tron.trident.proto.Contract
import org.tron.trident.proto.Response
import com.google.protobuf.InvalidProtocolBufferException

/**
 * Testnet-only native TRX transfer path using the official Trident SDK.
 * The API wrapper is built without a bound private key; a temporary SDK
 * KeyPair is supplied only to sign the already-reviewed transaction.
 *
 * Only one TransferContract is allowed. No TRC-10/TRC-20, smart-contract
 * calls, multi-contract transactions, or mainnet broadcast is exposed.
 */
internal class TronNileTransferPipeline(
    private val store: BiometricSecretStore,
    private val executor: Executor
) {
    fun reviewUnlockSignAndBroadcast(
        activity: FragmentActivity,
        senderAddress: String,
        recipientAddress: String,
        amountSun: Long,
        onSubmitted: (String) -> Unit,
        onError: (String) -> Unit,
        onBiometricFailed: () -> Unit
    ): BiometricPrompt {
        require(senderAddress.matches(Regex("^T[1-9A-HJ-NP-Za-km-z]{33}$"))) { "Sender TRON address is invalid" }
        require(recipientAddress.matches(Regex("^T[1-9A-HJ-NP-Za-km-z]{33}$"))) { "Recipient TRON address is invalid" }
        require(senderAddress != recipientAddress) { "Self-transfer is not supported" }
        require(amountSun in 1L..1_000_000_000_000_000L) { "TRX amount is outside the allowed range" }

        return store.beginLoad(
            activity = activity,
            onLoaded = { secret ->
                val phraseBytes = secret.copyOf()
                executor.execute {
                    var client: ApiWrapper? = null
                    var keyPair: KeyPair? = null
                    var finished = AtomicBoolean(false)
                    try {
                        val mnemonic = String(phraseBytes, Charsets.UTF_8)
                        require(NativeMnemonicDerivation.isValidMnemonic(mnemonic)) {
                            "Stored recovery material is invalid"
                        }
                        val node = NativeMnemonicDerivation.deriveNode(
                            mnemonic = mnemonic,
                            derivationPath = "m/44'/195'/0'/0/0"
                        )
                        val privateHex = node.privateKey.toString(16).padStart(64, '0')
                        require(privateHex.length == 64) { "Derived TRON key is invalid" }
                        keyPair = KeyPair(privateHex)
                        val derivedAddress = keyPair!!.toBase58CheckAddress()
                        require(derivedAddress == senderAddress) {
                            "Transaction sender does not match the unlocked TRON wallet"
                        }

                        // Public Nile fullnode and Solidity node; no private key is bound to ApiWrapper.
                        client = ApiWrapperBuilder("grpc.nile.trongrid.io:50051")
                            .withGrpcEndpointSolidity("grpc.nile.trongrid.io:50061")
                            .withTLS()
                            .withTimeout(15_000)
                            .build()

                        val senderBytes = ApiWrapper.parseAddress(senderAddress)
                        val recipientBytes = ApiWrapper.parseAddress(recipientAddress)
                        val unsigned = client!!.transfer(senderAddress, recipientAddress, amountSun)
                        val transaction = unsigned.transaction
                        require(transaction.rawData.contractCount == 1) {
                            "Only one TRX transfer contract is permitted"
                        }
                        val contract = transaction.rawData.getContract(0)
                        require(contract.type == Chain.Transaction.Contract.ContractType.TransferContract) {
                            "Unexpected TRON transaction type"
                        }
                        val transfer = contract.parameter.unpack(Contract.TransferContract::class.java)
                        require(transfer.ownerAddress == senderBytes) { "Unsigned transaction sender mismatch" }
                        require(transfer.toAddress == recipientBytes) { "Unsigned transaction recipient mismatch" }
                        require(transfer.amount == amountSun) { "Unsigned transaction amount mismatch" }
                        require(transaction.signatureCount == 0) { "Unsigned transaction already contains signatures" }

                        val rawDigest = MessageDigest.getInstance("SHA-256")
                            .digest(transaction.rawData.toByteArray())
                        require(MessageDigest.isEqual(rawDigest, unsigned.txid.toByteArray())) {
                            "TRON transaction ID does not match its raw data"
                        }
                        val expiry = transaction.rawData.expiration
                        val now = System.currentTimeMillis()
                        require(expiry > now && expiry <= now + 24L * 60L * 60L * 1000L) {
                            "TRON transaction expiry is invalid"
                        }

                        activity.runOnUiThread {
                            if (activity.isFinishing || activity.isDestroyed) {
                                if (finished.compareAndSet(false, true)) {
                                    client?.close()
                                    phraseBytes.fill(0)
                                }
                                return@runOnUiThread
                            }
                            val amountTrx = BigInteger.valueOf(amountSun).toBigDecimal()
                                .movePointLeft(6).stripTrailingZeros().toPlainString()
                            val txId = ApiWrapper.toHex(unsigned.txid)
                            AlertDialog.Builder(activity)
                                .setTitle("Review TRON Nile transfer")
                                .setMessage(
                                    "Network: TRON Nile testnet\n" +
                                    "From: $senderAddress\n" +
                                    "To: $recipientAddress\n" +
                                    "Asset: TRX\n" +
                                    "Amount: $amountTrx TRX\n" +
                                    "Transaction ID: $txId\n" +
                                    "Expiry: $expiry\n\n" +
                                    "Network bandwidth/resource costs may apply. Confirm only if these details are correct."
                                )
                                .setNegativeButton("Cancel") { _, _ ->
                                    if (finished.compareAndSet(false, true)) {
                                        client?.close()
                                        phraseBytes.fill(0)
                                    }
                                }
                                .setPositiveButton("Confirm and sign") { _, _ ->
                                    if (!finished.compareAndSet(false, true)) return@setPositiveButton
                                    executor.execute {
                                        try {
                                            val currentDigest = MessageDigest.getInstance("SHA-256")
                                                .digest(transaction.rawData.toByteArray())
                                            require(MessageDigest.isEqual(rawDigest, currentDigest)) {
                                                "Reviewed TRON transaction changed before signing"
                                            }
                                            val signed = client!!.signTransaction(unsigned, keyPair!!)
                                            require(signed.rawData == transaction.rawData) {
                                                "Signed TRON transaction raw data changed"
                                            }
                                            require(signed.signatureCount == 1) {
                                                "TRON transaction must contain exactly one signature"
                                            }
                                            val broadcastTxId = client!!.broadcastTransaction(signed)
                                            require(broadcastTxId.equals(txId, ignoreCase = true)) {
                                                "TRON node returned a different transaction ID"
                                            }
                                            activity.runOnUiThread { onSubmitted(broadcastTxId) }
                                        } catch (failure: Exception) {
                                            activity.runOnUiThread {
                                                onError(failure.message ?: "TRON Nile signing/broadcast failed")
                                            }
                                        } finally {
                                            client?.close()
                                            phraseBytes.fill(0)
                                        }
                                    }
                                }
                                .setOnCancelListener {
                                    if (finished.compareAndSet(false, true)) {
                                        client?.close()
                                        phraseBytes.fill(0)
                                    }
                                }
                                .show()
                        }
                    } catch (failure: Exception) {
                        client?.close()
                        phraseBytes.fill(0)
                        activity.runOnUiThread {
                            onError(failure.message ?: "TRON Nile transfer preparation failed")
                        }
                    }
                }
            },
            onError = { _, message -> onError(message.toString()) },
            onFailed = onBiometricFailed
        )
    }
}

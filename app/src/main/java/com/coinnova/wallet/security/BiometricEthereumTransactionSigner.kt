package com.coinnova.wallet.security

import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity
import java.math.BigInteger
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean
import org.web3j.crypto.Credentials
import org.web3j.crypto.ECKeyPair
import org.web3j.crypto.Keys
import org.web3j.crypto.RawTransaction
import org.web3j.crypto.TransactionEncoder

/**
 * Typed native-only Ethereum transfer intent. This deliberately supports
 * native ETH transfers only: no contract calls, token approvals, arbitrary
 * calldata, typed-data signing, or generic byte signing.
 */
internal data class EthereumTransferIntent(
    val chainId: Long,
    val sender: String,
    val recipient: String,
    val nonce: BigInteger,
    val gasPriceWei: BigInteger,
    val gasLimit: BigInteger,
    val valueWei: BigInteger
)

/**
 * One-shot approval created only after the native transaction review UI has
 * displayed the validated fields and the user explicitly confirmed them.
 * Never construct or expose this token through a WebView/JavaScript bridge.
 */
internal class TransactionReviewApproval private constructor(
    internal val digest: ByteArray
) {
    private val consumed = AtomicBoolean(false)

    internal fun consume(expectedDigest: ByteArray): Boolean =
        MessageDigest.isEqual(digest, expectedDigest) && consumed.compareAndSet(false, true)

    companion object {
        internal fun afterNativeUserConfirmation(intent: EthereumTransferIntent): TransactionReviewApproval {
            val validated = EthereumTransferPolicy.validate(intent)
            return TransactionReviewApproval(EthereumTransferPolicy.digest(validated))
        }
    }
}

internal object EthereumTransferPolicy {
    private val MAX_GAS_PRICE = BigInteger("500000000000")
    private val MIN_GAS_LIMIT = BigInteger("21000")
    private val MAX_VALUE = BigInteger("1000000000000000000000000")

    /** Only Ethereum mainnet and Sepolia are recognized; caller must show the exact network. */
    fun validate(intent: EthereumTransferIntent): EthereumTransferIntent {
        require(intent.chainId == 1L || intent.chainId == 11155111L) { "Unsupported Ethereum network" }
        require(isAddress(intent.sender)) { "Sender address is invalid" }
        require(isAddress(intent.recipient)) { "Recipient address is invalid" }
        require(!intent.sender.equals(intent.recipient, ignoreCase = true)) { "Self-transfer is not supported" }
        require(intent.nonce.signum() >= 0 && intent.nonce.bitLength() <= 64) { "Nonce is invalid" }
        require(intent.gasPriceWei.signum() > 0 && intent.gasPriceWei <= MAX_GAS_PRICE) { "Gas price is outside the allowed range" }
        require(intent.gasLimit == MIN_GAS_LIMIT) { "Only a standard 21,000-gas native ETH transfer is supported" }
        require(intent.valueWei.signum() > 0 && intent.valueWei <= MAX_VALUE) { "Transfer amount is outside the allowed range" }
        return intent.copy(
            sender = Keys.toChecksumAddress(intent.sender),
            recipient = Keys.toChecksumAddress(intent.recipient)
        )
    }

    internal fun digest(intent: EthereumTransferIntent): ByteArray {
        val canonical = listOf(
            intent.chainId.toString(), intent.sender.lowercase(), intent.recipient.lowercase(),
            intent.nonce.toString(), intent.gasPriceWei.toString(), intent.gasLimit.toString(),
            intent.valueWei.toString()
        ).joinToString("|")
        return MessageDigest.getInstance("SHA-256").digest(canonical.toByteArray(StandardCharsets.UTF_8))
    }

    private fun isAddress(value: String): Boolean =
        value.matches(Regex("^0x[0-9a-fA-F]{40}$"))
}

/**
 * Signs a user-approved, native ETH transfer after a fresh biometric unlock.
 * The mnemonic remains in the native biometric store; neither it nor private
 * key material is returned to the caller. The caller receives signed tx bytes
 * only for a native broadcast path. This class is not a WebView bridge.
 */
internal class BiometricEthereumTransactionSigner(
    private val store: BiometricSecretStore
) {
    fun beginSign(
        activity: FragmentActivity,
        intent: EthereumTransferIntent,
        approval: TransactionReviewApproval,
        onSigned: (ByteArray) -> Unit,
        onError: (Int, CharSequence) -> Unit,
        onFailed: () -> Unit
    ): BiometricPrompt {
        val validated = EthereumTransferPolicy.validate(intent)
        val digest = EthereumTransferPolicy.digest(validated)
        require(approval.consume(digest)) { "Transaction approval is invalid, altered, or already used" }

        return store.beginLoad(
            activity = activity,
            onLoaded = { secret ->
                var signed: ByteArray? = null
                try {
                    val mnemonic = String(secret, StandardCharsets.UTF_8)
                    require(NativeMnemonicDerivation.isValidMnemonic(mnemonic)) {
                        "Stored recovery material is invalid"
                    }
                    val node = NativeMnemonicDerivation.deriveNode(mnemonic)
                    val derivedKeyPair = ECKeyPair.create(node.privateKey)
                    val derivedAddress = Keys.toChecksumAddress(Keys.getAddress(derivedKeyPair.publicKey))
                    require(derivedAddress.equals(validated.sender, ignoreCase = true)) {
                        "Transaction sender does not match the unlocked wallet"
                    }
                    val credentials = Credentials.create(ECKeyPair.create(node.privateKey))
                    val raw = RawTransaction.createEtherTransaction(
                        validated.nonce,
                        validated.gasPriceWei,
                        validated.gasLimit,
                        validated.recipient,
                        validated.valueWei
                    )
                    signed = TransactionEncoder.signMessage(raw, validated.chainId, credentials)
                    onSigned(signed!!.copyOf())
                } catch (failure: Exception) {
                    onError(BiometricPrompt.ERROR_UNABLE_TO_PROCESS, failure.message ?: "Transaction signing failed")
                } finally {
                    signed?.fill(0)
                    secret.fill(0)
                }
            },
            onError = onError,
            onFailed = onFailed
        )
    }
}

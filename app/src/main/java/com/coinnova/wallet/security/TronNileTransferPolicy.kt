package com.coinnova.wallet.security

/** Narrow, validated Nile-only TRX transfer request. Amount is expressed in SUN. */
internal data class TronNileTransferIntent(
    val senderAddress: String,
    val recipientAddress: String,
    val amountSun: Long
)

internal object TronNileTransferPolicy {
    private val ADDRESS = Regex("^T[1-9A-HJ-NP-Za-km-z]{33}$")
    private const val MAX_AMOUNT_SUN = 1_000_000_000_000_000L

    fun validate(
        senderAddress: String,
        recipientAddress: String,
        amountSun: Long
    ): TronNileTransferIntent {
        require(ADDRESS.matches(senderAddress)) { "Sender TRON address is invalid" }
        require(ADDRESS.matches(recipientAddress)) { "Recipient TRON address is invalid" }
        require(senderAddress != recipientAddress) { "Self-transfer is not supported" }
        require(amountSun in 1L..MAX_AMOUNT_SUN) { "TRX amount is outside the allowed range" }
        return TronNileTransferIntent(senderAddress, recipientAddress, amountSun)
    }
}

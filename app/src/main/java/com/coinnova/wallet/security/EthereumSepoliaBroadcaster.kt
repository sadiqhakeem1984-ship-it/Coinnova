package com.coinnova.wallet.security

import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executor
import org.json.JSONObject
import org.web3j.crypto.Hash
import org.web3j.utils.Numeric

/** HTTPS-only, Sepolia-only native JSON-RPC broadcaster. */
internal class EthereumSepoliaBroadcaster(
    private val endpoint: String,
    private val executor: Executor
) {
    init {
        val url = URL(endpoint)
        require(url.protocol == "https" && url.host.isNotBlank()) {
            "Ethereum RPC endpoint must be a valid HTTPS URL"
        }
    }

    fun broadcast(
        chainId: Long,
        signedTransaction: ByteArray,
        onResult: (String) -> Unit,
        onError: (String) -> Unit
    ) {
        require(chainId == 11155111L) { "Only Sepolia testnet broadcast is enabled" }
        require(signedTransaction.isNotEmpty()) { "Signed transaction is empty" }
        val rawHex = Numeric.toHexString(signedTransaction)
        val expectedHash = "0x" + Numeric.toHexStringNoPrefix(Hash.sha3(signedTransaction)).lowercase()
        executor.execute {
            try {
                val chainResponse = postRpc(JSONObject()
                    .put("jsonrpc", "2.0")
                    .put("id", 0)
                    .put("method", "eth_chainId")
                    .put("params", org.json.JSONArray()))
                requireSepoliaChainId(chainResponse)
                val sendResponse = postRpc(JSONObject()
                    .put("jsonrpc", "2.0")
                    .put("id", 1)
                    .put("method", "eth_sendRawTransaction")
                    .put("params", org.json.JSONArray().put(rawHex)))
                val returnedHash = parseTransactionHash(sendResponse)
                require(returnedHash == expectedHash) {
                    "RPC transaction hash does not match the signed transaction"
                }
                onResult(returnedHash)
            } catch (failure: Exception) {
                onError(failure.message ?: "Sepolia broadcast failed")
            }
        }
    }

    private fun postRpc(request: JSONObject): String {
        val connection = URL(endpoint).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 10_000
            connection.readTimeout = 15_000
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(request.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val response = BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }
            require(code in 200..299) { "Ethereum RPC returned HTTP $code" }
            return response
        } finally {
            connection.disconnect()
        }
    }

    /** Parses the JSON-RPC chain id and fails closed unless it is Sepolia. */
    internal fun requireSepoliaChainId(response: String): String {
        val chainId = parseChainId(response)
        require(chainId == "0xaa36a7") {
            "Configured RPC endpoint is not Ethereum Sepolia"
        }
        return chainId
    }

    internal fun parseChainId(response: String): String {
        val json = JSONObject(response)
        require(json.optString("jsonrpc") == "2.0") { "Invalid JSON-RPC version" }
        require(json.optInt("id", -1) == 0) { "Unexpected JSON-RPC response id" }
        require(!json.has("error")) { "Ethereum RPC chain check failed" }
        val chainId = json.optString("result").lowercase()
        require(chainId.matches(Regex("^0x[0-9a-f]+$"))) { "RPC returned an invalid chain id" }
        return chainId
    }

    internal fun parseTransactionHash(response: String): String {
        val json = JSONObject(response)
        require(json.optString("jsonrpc") == "2.0") { "Invalid JSON-RPC version" }
        require(json.optInt("id", -1) == 1) { "Unexpected JSON-RPC response id" }
        if (json.has("error")) {
            val error = json.optJSONObject("error")
            throw IllegalStateException(error?.optString("message") ?: "Ethereum RPC rejected transaction")
        }
        val hash = json.optString("result")
        require(hash.matches(Regex("^0x[0-9a-fA-F]{64}$"))) { "RPC returned an invalid transaction hash" }
        return hash.lowercase()
    }
}

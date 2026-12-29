package com.coinnova.wallet.security

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class EthereumSepoliaBroadcasterTest {
    private val broadcaster = EthereumSepoliaBroadcaster(
        "https://rpc.sepolia.org",
        java.util.concurrent.Executor { it.run() }
    )

    @Test fun acceptsSepoliaChainIdOnly() {
        assertEquals(
            "0xaa36a7",
            broadcaster.parseChainId("""{"jsonrpc":"2.0","id":0,"result":"0xaa36a7"}""")
        )
        assertEquals(
            "0x1",
            broadcaster.parseChainId("""{"jsonrpc":"2.0","id":0,"result":"0x1"}""")
        )
        assertThrows(IllegalArgumentException::class.java) {
            broadcaster.requireSepoliaChainId("""{"jsonrpc":"2.0","id":0,"result":"0x1"}""")
        }
        assertEquals(
            "0xaa36a7",
            broadcaster.requireSepoliaChainId("""{"jsonrpc":"2.0","id":0,"result":"0xaa36a7"}""")
        )
    }

    @Test fun rejectsUnexpectedChainResponseIdAndRpcError() {
        assertThrows(IllegalArgumentException::class.java) {
            broadcaster.parseChainId("""{"jsonrpc":"2.0","id":1,"result":"0xaa36a7"}""")
        }
        assertThrows(IllegalArgumentException::class.java) {
            broadcaster.parseChainId("""{"jsonrpc":"2.0","id":0,"error":{"message":"wrong network"}}""")
        }
    }

    @Test fun acceptsOnlyWellFormedTransactionHash() {
        val hash = "0x" + "a".repeat(64)
        assertEquals(
            hash,
            broadcaster.parseTransactionHash("""{"jsonrpc":"2.0","id":1,"result":"$hash"}""")
        )
        assertThrows(IllegalArgumentException::class.java) {
            broadcaster.parseTransactionHash("""{"jsonrpc":"2.0","id":1,"result":"0x1234"}""")
        }
    }

    @Test fun rejectsUnexpectedHashResponseIdAndRpcError() {
        assertThrows(IllegalArgumentException::class.java) {
            broadcaster.parseTransactionHash("""{"jsonrpc":"2.0","id":2,"result":"0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}""")
        }
        assertThrows(IllegalStateException::class.java) {
            broadcaster.parseTransactionHash("""{"jsonrpc":"2.0","id":1,"error":{"message":"insufficient funds"}}""")
        }
    }

    @Test fun refusesNonHttpsRpcEndpoint() {
        assertThrows(IllegalArgumentException::class.java) {
            EthereumSepoliaBroadcaster("http://localhost:8545", java.util.concurrent.Executor { it.run() })
        }
    }
}

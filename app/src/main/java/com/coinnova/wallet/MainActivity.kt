package com.coinnova.wallet

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

/** Minimal native shell. Wallet UI/WebView integration is intentionally not enabled yet. */
class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(TextView(this).apply {
            text = "CoinNova\nSecure Android foundation"
            textSize = 22f
            setPadding(32, 48, 32, 32)
        })
    }
}

package com.coinnova.wallet

import android.os.Bundle
import android.app.AlertDialog
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.text.InputType
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity
import com.coinnova.wallet.security.BiometricSecretStore
import com.coinnova.wallet.security.TestnetWalletProvisioner

/**
 * Test-only native setup screen for independent Sepolia and TRON Nile wallets.
 * Recovery material stays in native code and is encrypted behind Android Keystore
 * strong-biometric authentication. Never use real funds in this test build.
 */
class MainActivity : FragmentActivity() {
    private lateinit var store: BiometricSecretStore
    private lateinit var status: TextView
    private lateinit var ethereumTestStore: BiometricSecretStore
    private lateinit var tronTestStore: BiometricSecretStore
    private lateinit var testnetProvisioner: TestnetWalletProvisioner
    private var importInProgress = false
    private var recoveryPhraseInput: EditText? = null
    private var activePrompt: BiometricPrompt? = null

    private val demoSecret = "CoinNova biometric storage demo — not a wallet secret"
        .toByteArray(Charsets.UTF_8)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        store = BiometricSecretStore(noBackupFilesDir, "biometric-demo")
        ethereumTestStore = BiometricSecretStore(noBackupFilesDir, "sepolia-test-wallet")
        tronTestStore = BiometricSecretStore(noBackupFilesDir, "tron-nile-test-wallet")
        testnetProvisioner = TestnetWalletProvisioner(ethereumTestStore, tronTestStore)
        status = TextView(this).apply {
            textSize = 16f
            text = "Checking strong biometric availability…"
        }

        val phraseInput = EditText(this).apply {
            hint = "Enter the 12–24 word recovery phrase for the selected testnet"
            inputType = InputType.TYPE_CLASS_TEXT or
                InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS or
                InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
            minLines = 3
            maxLines = 5
            setSingleLine(false)
            setSaveEnabled(false)
            importantForAutofill = android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        }
        recoveryPhraseInput = phraseInput
        val createEthereumButton = Button(this).apply {
            text = "Create Ethereum Sepolia test wallet"
            setOnClickListener { createTestWallet(false) }
        }
        val createTronButton = Button(this).apply {
            text = "Create TRON Nile test wallet"
            setOnClickListener { createTestWallet(true) }
        }
        val restoreEthereumButton = Button(this).apply {
            text = "Restore Ethereum Sepolia wallet"
            setOnClickListener { restoreTestWallet(false) }
        }
        val restoreTronButton = Button(this).apply {
            text = "Restore TRON Nile wallet"
            setOnClickListener { restoreTestWallet(true) }
        }

        val saveButton = Button(this).apply {
            text = "Save demo record with biometric"
            setOnClickListener { saveDemoRecord() }
        }
        val unlockButton = Button(this).apply {
            text = "Unlock demo record with biometric"
            setOnClickListener { unlockDemoRecord() }
        }
        val deleteButton = Button(this).apply {
            text = "Delete demo record"
            setOnClickListener {
                // Do not delete a key or record while an authenticated operation
                // is still pending against that same key.
                cancelActivePrompt()
                try {
                    store.delete()
                    status.text = "Demo record and its device key deleted."
                } catch (failure: Exception) {
                    status.text = "Delete failed: ${failure.message ?: "unknown error"}"
                }
            }
        }

        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(32, 48, 32, 32)
            addView(TextView(this@MainActivity).apply {
                text = "CoinNova\nTestnet wallet setup"
                textSize = 24f
            })
            addView(TextView(this@MainActivity).apply {
                text = "TESTNET ONLY. Creates independent random wallets with separate biometric-protected records. Never use real funds."
                textSize = 14f
            })
            addView(TextView(this@MainActivity).apply {
                text = "Write each recovery phrase on paper and store it offline. It is shown once after biometric encryption. Never share it. Restore using the matching chain button."
                textSize = 14f
            })
            addView(phraseInput)
            addView(createEthereumButton)
            addView(createTronButton)
            addView(restoreEthereumButton)
            addView(restoreTronButton)
            addView(status)
            addView(saveButton)
            addView(unlockButton)
            addView(deleteButton)
        })
        updateBiometricAvailability()
    }

    override fun onDestroy() {
        // Cancel an in-flight CryptoObject prompt so its callbacks can release
        // pending secret buffers instead of leaving them captured by a dead screen.
        activePrompt?.cancelAuthentication()
        activePrompt = null
        demoSecret.fill(0)
        recoveryPhraseInput?.text?.clear()
        recoveryPhraseInput = null
        super.onDestroy()
    }


    private fun createTestWallet(isTron: Boolean) {
        if (activePrompt != null || importInProgress) {
            showStatusIfActive("Finish or cancel the current operation first.")
            return
        }
        val store = if (isTron) tronTestStore else ethereumTestStore
        if (store.canAuthenticate(this) != BiometricManager.BIOMETRIC_SUCCESS) {
            updateBiometricAvailability()
            return
        }
        importInProgress = true
        val label = if (isTron) "TRON Nile" else "Ethereum Sepolia"
        try {
            val created: (String, String) -> Unit = { address, phrase ->
                activePrompt = null
                importInProgress = false
                showStatusIfActive("$label test wallet created. Public address: $address")
                if (!isFinishing && !isDestroyed) {
                    AlertDialog.Builder(this)
                        .setTitle("$label recovery phrase — write it down")
                        .setMessage("$phrase\n\nWrite this phrase on paper and keep it offline. Anyone with it can control the wallet. Never share it.")
                        .setPositiveButton("I wrote it down", null)
                        .setCancelable(false)
                        .show()
                }
            }
            val failed: (Int, CharSequence) -> Unit = { _, message ->
                activePrompt = null
                importInProgress = false
                showStatusIfActive("$label wallet creation failed: $message")
            }
            val biometricFailed: () -> Unit = {
                showStatusIfActive("Biometric not recognized. Try again.")
            }
            activePrompt = if (isTron) {
                testnetProvisioner.createTronNile(this, created, failed, biometricFailed)
            } else {
                testnetProvisioner.createEthereum(this, created, failed, biometricFailed)
            }
        } catch (failure: Exception) {
            activePrompt = null
            importInProgress = false
            showStorageFailure(failure)
        }
    }

    private fun restoreTestWallet(isTron: Boolean) {
        if (activePrompt != null || importInProgress) {
            showStatusIfActive("Finish or cancel the current operation first.")
            return
        }
        val input = recoveryPhraseInput?.text
        val phrase = input?.let { editable ->
            CharArray(editable.length).also { chars -> editable.getChars(0, editable.length, chars, 0) }
        } ?: charArrayOf()
        input?.clear()
        val store = if (isTron) tronTestStore else ethereumTestStore
        val label = if (isTron) "TRON Nile" else "Ethereum Sepolia"
        if (phrase.isEmpty()) {
            phrase.fill('\u0000')
            showStatusIfActive("Enter the 12-word recovery phrase to restore.")
            return
        }
        if (store.canAuthenticate(this) != BiometricManager.BIOMETRIC_SUCCESS) {
            phrase.fill('\u0000')
            updateBiometricAvailability()
            return
        }
        importInProgress = true
        try {
            val restored: (String) -> Unit = { address ->
                activePrompt = null
                importInProgress = false
                showStatusIfActive("$label wallet restored. Public address: $address")
            }
            val failed: (Int, CharSequence) -> Unit = { _, message ->
                activePrompt = null
                importInProgress = false
                showStatusIfActive("$label recovery failed: $message")
            }
            val biometricFailed: () -> Unit = {
                showStatusIfActive("Biometric not recognized. Try again.")
            }
            activePrompt = if (isTron) {
                testnetProvisioner.restoreTronNile(this, phrase, restored, failed, biometricFailed)
            } else {
                testnetProvisioner.restoreEthereum(this, phrase, restored, failed, biometricFailed)
            }
        } catch (failure: Exception) {
            activePrompt = null
            importInProgress = false
            showStorageFailure(failure)
        } finally {
            phrase.fill('\u0000')
        }
    }

    private fun showStatusIfActive(message: String) {
        if (!isFinishing && !isDestroyed && ::status.isInitialized) {
            status.text = message
        }
    }

    private fun cancelActivePrompt() {
        activePrompt?.cancelAuthentication()
        activePrompt = null
    }

    private fun showStorageFailure(failure: Exception) {
        status.text = if (failure is com.coinnova.wallet.security.WalletKeyInvalidatedException) {
            // Never delete the ciphertext or silently generate a replacement key here.
            "Device security settings changed and this device key is no longer usable. " +
                "The encrypted wallet record is preserved. Restore CoinNova with your recovery phrase; " +
                "do not delete app data before confirming recovery."
        } else {
            "Wallet storage operation failed: ${failure.message ?: "unknown error"}"
        }
    }

    private fun updateBiometricAvailability() {
        val result = store.canAuthenticate(this)
        status.text = when (result) {
            BiometricManager.BIOMETRIC_SUCCESS -> "Strong biometric authentication is available."
            BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED ->
                "No strong biometric is enrolled. Enroll one in Android settings to test."
            BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE ->
                "This device has no biometric hardware supported by this flow."
            BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE ->
                "Biometric hardware is temporarily unavailable."
            else -> "Strong biometric authentication unavailable (status $result)."
        }
    }

    private fun saveDemoRecord() {
        if (activePrompt != null) {
            showStatusIfActive("A biometric operation is already in progress. Finish or cancel it first.")
            return
        }
        if (store.canAuthenticate(this) != BiometricManager.BIOMETRIC_SUCCESS) {
            updateBiometricAvailability()
            return
        }
        val input = demoSecret.copyOf()
        try {
            activePrompt = store.beginSave(
                activity = this,
                secret = input,
                onSaved = {
                    activePrompt = null
                    showStatusIfActive("Demo record encrypted and saved after biometric approval.")
                },
                onError = { _, message ->
                    activePrompt = null
                    showStatusIfActive("Biometric save failed: $message")
                },
                onFailed = {
                    // A non-match does not dismiss BiometricPrompt. Keep the
                    // prompt handle so another operation cannot start until
                    // success, terminal error, or explicit cancellation.
                    showStatusIfActive("Biometric not recognized. You can try again.")
                }
            )
        } catch (failure: Exception) {
            activePrompt = null
            showStorageFailure(failure)
        } finally {
            input.fill(0)
        }
    }

    private fun unlockDemoRecord() {
        if (activePrompt != null) {
            showStatusIfActive("A biometric operation is already in progress. Finish or cancel it first.")
            return
        }
        if (store.canAuthenticate(this) != BiometricManager.BIOMETRIC_SUCCESS) {
            updateBiometricAvailability()
            return
        }
        try {
            activePrompt = store.beginLoad(
                activity = this,
                onLoaded = { unlocked ->
                    activePrompt = null
                    showStatusIfActive(
                        if (unlocked.contentEquals(demoSecret)) {
                            "Biometric unlock verified. Demo secret matched; bytes cleared."
                        } else {
                            "Biometric unlock returned unexpected demo data."
                        }
                    )
                },
                onError = { _, message ->
                    activePrompt = null
                    showStatusIfActive("Biometric unlock failed: $message")
                },
                onFailed = {
                    // A non-match does not dismiss BiometricPrompt. Keep the
                    // prompt handle so another operation cannot start until
                    // success, terminal error, or explicit cancellation.
                    showStatusIfActive("Biometric not recognized. You can try again.")
                }
            )
        } catch (failure: Exception) {
            activePrompt = null
            showStorageFailure(failure)
        }
    }
}

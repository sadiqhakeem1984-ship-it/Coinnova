package com.coinnova.wallet

import android.os.Bundle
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
import com.coinnova.wallet.security.KeystoreVault
import com.coinnova.wallet.security.NativeWalletRecovery
import com.coinnova.wallet.security.SensitiveCharArrayHandoff
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.Future

/**
 * Test-only native screen for biometric storage and recovery-import smoke tests.
 * The biometric record uses a synthetic marker; recovery import accepts published
 * BIP-39 test vectors only, never a real wallet phrase or funds.
 */
class MainActivity : FragmentActivity() {
    private lateinit var store: BiometricSecretStore
    private lateinit var status: TextView
    private lateinit var recoveryImport: NativeWalletRecovery
    private var importInProgress = false
    private val importExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private var importTask: Future<*>? = null
    private var recoveryPhraseInput: EditText? = null
    // The Activity and worker never mutate the same CharArray: the worker claims
    // a private copy under the handoff lock; onDestroy clears only an unclaimed input.
    private val pendingRecoveryPhrase = SensitiveCharArrayHandoff()
    private var activePrompt: BiometricPrompt? = null

    private val demoSecret = "CoinNova biometric storage demo — not a wallet secret"
        .toByteArray(Charsets.UTF_8)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        store = BiometricSecretStore(noBackupFilesDir, "biometric-demo")
        recoveryImport = NativeWalletRecovery(KeystoreVault(noBackupFilesDir, "primary"))
        status = TextView(this).apply {
            textSize = 16f
            text = "Checking strong biometric availability…"
        }

        val phraseInput = EditText(this).apply {
            hint = "Enter 12, 15, 18, 21, or 24 recovery words"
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
        val importButton = Button(this).apply {
            text = "Import recovery phrase securely"
            setOnClickListener {
                if (importInProgress) return@setOnClickListener
                val input = recoveryPhraseInput?.text
                val phrase = input?.let { editable -> CharArray(editable.length).also { chars -> editable.getChars(0, editable.length, chars, 0) } } ?: charArrayOf()
                input?.clear()
                if (phrase.isEmpty() || phrase.all { it.isWhitespace() }) {
                    phrase.fill('\u0000')
                    showStatusIfActive("Enter your recovery phrase to continue.")
                    return@setOnClickListener
                }
                importInProgress = true
                pendingRecoveryPhrase.publish(phrase)
                showStatusIfActive("Validating phrase and saving it in Android Keystore-backed storage…")
                importTask = importExecutor.submit {
                    try {
                        val phraseForWorker = pendingRecoveryPhrase.claim(phrase)
                            ?: throw java.util.concurrent.CancellationException("Recovery import cancelled")
                        val address = try {
                            if (Thread.currentThread().isInterrupted) {
                                throw java.util.concurrent.CancellationException("Recovery import cancelled")
                            }
                            recoveryImport.importEthereumPhrase(phraseForWorker)
                        } finally {
                            // NativeWalletRecovery also clears this buffer; this outer
                            // finally covers cancellation before that call begins.
                            phraseForWorker.fill('\u0000')
                        }
                        runOnUiThread {
                            importInProgress = false
                            showStatusIfActive("Recovery phrase imported securely. Ethereum address: $address")
                        }
                    } catch (failure: Exception) {
                        runOnUiThread {
                            importInProgress = false
                            showStatusIfActive(
                                failure.message ?: "Recovery import failed. Existing wallet data was not changed."
                            )
                        }
                    } finally {
                        // Also clear the UI-owned array if the task failed before claiming it.
                        phrase.fill('\u0000')
                        pendingRecoveryPhrase.clearIfPending(phrase)
                    }
                }
            }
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
                text = "CoinNova\nBiometric storage test"
                textSize = 24f
            })
            addView(TextView(this@MainActivity).apply {
                text = "Test only. Biometric storage uses a synthetic marker; recovery import uses published BIP-39 test vectors only. Never enter a real wallet phrase or use real funds."
                textSize = 14f
            })
            addView(TextView(this@MainActivity).apply {
                text = "TEST ONLY: use a published BIP-39 test phrase, never a real wallet phrase. Standard Ethereum path only; optional BIP-39 passphrase is not supported. Phrase stays in native Android code and is not sent to WebView or JavaScript."
                textSize = 14f
            })
            addView(phraseInput)
            addView(importButton)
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
        // If the worker already claimed the phrase, it owns a separate copy and
        // NativeWalletRecovery clears that copy in its finally block.
        pendingRecoveryPhrase.clear()
        importTask?.cancel(true)
        importTask = null
        importExecutor.shutdownNow()
        super.onDestroy()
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

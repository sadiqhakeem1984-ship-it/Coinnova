package com.coinnova.wallet.security

/**
 * Transfers ownership of a sensitive character buffer from an Activity to a worker.
 *
 * The worker receives a private copy and owns clearing it. Clearing the handoff
 * can therefore never mutate a buffer while the worker is converting or using it.
 */
internal class SensitiveCharArrayHandoff {
    private val lock = Any()
    private var pending: CharArray? = null

    fun publish(value: CharArray) = synchronized(lock) {
        pending?.fill('\u0000')
        pending = value
    }

    /** Returns a worker-owned copy and zeroes the Activity-owned source atomically. */
    fun claim(expected: CharArray): CharArray? = synchronized(lock) {
        if (pending !== expected) return@synchronized null
        pending = null
        expected.copyOf().also { expected.fill('\u0000') }
    }

    /** Clears only an unclaimed buffer, leaving any worker-owned copy untouched. */
    fun clearIfPending(expected: CharArray) = synchronized(lock) {
        if (pending === expected) {
            expected.fill('\u0000')
            pending = null
        }
    }

    /** Clears any buffer that has not yet been claimed by the worker. */
    fun clear() = synchronized(lock) {
        pending?.fill('\u0000')
        pending = null
    }
}

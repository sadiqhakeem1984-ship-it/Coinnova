'use strict';

const { randomUUID } = require('node:crypto');

const NETWORKS = new Set(['BTC', 'ETH', 'BNB', 'TRON', 'OTHER']);
const STATUSES = new Set(['pending', 'in_review', 'resolved', 'rejected']);

function requiredText(value, field, max=256) {
  if (typeof value !== 'string') throw new TypeError(field + ' is required.');
  const clean = value.trim();
  if (!clean || clean.length > max) throw new TypeError(field + ' is invalid.');
  return clean;
}

function validateRecoveryRequest(input) {
  if (!input || typeof input !== 'object') throw new TypeError('Request details are required.');
  const network = requiredText(input.network, 'Network', 16).toUpperCase();
  if (!NETWORKS.has(network)) throw new TypeError('Unsupported network.');
  const txHash = requiredText(input.txHash, 'Transaction ID', 128);
  if (!/^[a-fA-F0-9]{32,128}$/.test(txHash)) throw new TypeError('Transaction ID must be 32–128 hexadecimal characters.');
  const mistakenAddress = requiredText(input.mistakenAddress, 'Recipient address', 160);
  if (/\\s/.test(mistakenAddress)) throw new TypeError('Recipient address must not contain spaces.');
  const amount = requiredText(input.amount, 'Amount', 64);
  if (!/^[0-9]+(?:\\.[0-9]{1,18})?(?:\\s?[a-zA-Z0-9._-]{1,16})?$/.test(amount)) throw new TypeError('Amount format is invalid.');
  const returnAddress = requiredText(input.returnAddress, 'Return address', 160);
  if (/\\s/.test(returnAddress)) throw new TypeError('Return address must not contain spaces.');
  const contact = input.contact == null ? null : requiredText(input.contact, 'Contact', 254);
  return { network, txHash, mistakenAddress, amount, returnAddress, contact };
}

function createRecoveryService({ pool, idFactory = randomUUID } = {}) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('A database pool is required.');
  return {
    async createTicket({ userId, request }) {
      const owner = requiredText(userId, 'Authenticated user ID', 128);
      const details = validateRecoveryRequest(request);
      const ticketId = idFactory();
      const result = await pool.query(
        `INSERT INTO recovery_tickets
          (ticket_id, user_id, network, tx_hash, mistaken_address, amount, return_address, contact, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending')
         RETURNING ticket_id, network, tx_hash, status, created_at`,
        [ticketId, owner, details.network, details.txHash, details.mistakenAddress,
          details.amount, details.returnAddress, details.contact]
      );
      return result.rows[0];
    },

    async getTicket({ userId, ticketId }) {
      const owner = requiredText(userId, 'Authenticated user ID', 128);
      const id = requiredText(ticketId, 'Ticket ID', 64);
      const result = await pool.query(
        `SELECT ticket_id, network, tx_hash, status, created_at, updated_at
           FROM recovery_tickets WHERE ticket_id = $1 AND user_id = $2`,
        [id, owner]
      );
      return result.rows[0] || null;
    }
  };
}

module.exports = { createRecoveryService, validateRecoveryRequest, NETWORKS, STATUSES };

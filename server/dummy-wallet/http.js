'use strict';

const ROUTES = Object.freeze({
  wallet: '/api/dummy-wallet',
  history: '/api/dummy-wallet/history',
  transfers: '/api/dummy-wallet/transfers',
  adminDistributions: '/api/dummy-wallet/admin/distributions'
});

function userIdFromVerifiedSession(req) {
  const value = req && req.auth && req.auth.userId;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function send(res, status, body) {
  return res.status(status).json(body);
}

function asyncRoute(work) {
  return async function route(req, res) {
    try {
      const userId = userIdFromVerifiedSession(req);
      if (!userId) return send(res, 401, { error: 'Authentication required.' });
      const result = await work(req, userId);
      return send(res, 200, result);
    } catch (error) {
      // Never return database errors or SQL details to the caller.
      if (error && error.code) return send(res, 500, { error: 'Dummy wallet service is temporarily unavailable.' });
      return send(res, 400, { error: error && error.message ? error.message : 'Invalid wallet request.' });
    }
  };
}

function requestId(req) {
  const value = req && req.headers && req.headers['idempotency-key'];
  return typeof value === 'string' ? value.trim() : '';
}

function createDummyWalletHandlers({ service } = {}) {
  if (!service || typeof service.getOrCreateWallet !== 'function' ||
      typeof service.getHistory !== 'function' || typeof service.transfer !== 'function' ||
      typeof service.adminDistribute !== 'function') {
    throw new TypeError('A complete dummy wallet service is required.');
  }

  return {
    getWallet: asyncRoute(async (_req, userId) => ({
      wallet: await service.getOrCreateWallet(userId)
    })),

    getHistory: asyncRoute(async (req, userId) => {
      const rawLimit = req.query && req.query.limit;
      const limit = rawLimit == null ? 50 : Number(rawLimit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new TypeError('History limit must be an integer from 1 to 100.');
      }
      return { transactions: await service.getHistory(userId, limit) };
    }),

    transfer: asyncRoute(async (req, userId) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const key = requestId(req);
      if (!key || key.length > 128) throw new TypeError('A valid Idempotency-Key header is required.');
      return {
        transfer: await service.transfer({
          actorUserId: userId,
          toWalletId: body.toWalletId,
          amount: body.amount,
          network: body.network,
          idempotencyKey: key
        })
      };
    }),

    adminDistribute: asyncRoute(async (req, userId) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const key = requestId(req);
      if (!key || key.length > 128) throw new TypeError('A valid Idempotency-Key header is required.');
      return {
        distribution: await service.adminDistribute({
          adminUserId: userId,
          toWalletId: body.toWalletId,
          amount: body.amount,
          network: body.network,
          idempotencyKey: key
        })
      };
    })
  };
}

function mountDummyWalletRoutes({ app, service, requireAuth, requireAdmin } = {}) {
  if (!app || typeof app.get !== 'function' || typeof app.post !== 'function') {
    throw new TypeError('An Express-compatible app is required.');
  }
  if (typeof requireAuth !== 'function' || typeof requireAdmin !== 'function') {
    throw new TypeError('Verified-session authentication and admin middleware are required.');
  }
  const handlers = createDummyWalletHandlers({ service });
  app.get(ROUTES.wallet, requireAuth, handlers.getWallet);
  app.get(ROUTES.history, requireAuth, handlers.getHistory);
  app.post(ROUTES.transfers, requireAuth, handlers.transfer);
  app.post(ROUTES.adminDistributions, requireAuth, requireAdmin, handlers.adminDistribute);
  return ROUTES;
}

module.exports = { ROUTES, createDummyWalletHandlers, mountDummyWalletRoutes };

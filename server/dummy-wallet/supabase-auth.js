'use strict';

function parseAdminIds(value = '') {
  return new Set(String(value).split(',').map(id => id.trim()).filter(Boolean));
}

function createSupabaseAuthMiddleware({
  supabaseUrl = process.env.SUPABASE_URL,
  anonKey = process.env.SUPABASE_ANON_KEY,
  adminUserIds = process.env.COINNOVA_DNV_ADMIN_USER_IDS,
  fetchImpl = globalThis.fetch
} = {}) {
  if (!supabaseUrl || !anonKey) {
    throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY are required for Supabase authentication.');
  }
  let base;
  try { base = new URL(supabaseUrl); } catch { throw new Error('SUPABASE_URL must be a valid URL.'); }
  if (base.protocol !== 'https:' && base.hostname !== 'localhost') {
    throw new Error('Supabase authentication requires HTTPS.');
  }
  if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
  const admins = parseAdminIds(adminUserIds);

  async function requireAuth(req, res, next) {
    const header = req && req.headers && (req.headers.authorization || req.headers.Authorization);
    const match = typeof header === 'string' && /^Bearer ([^\s]+)$/i.exec(header);
    if (!match || match[1].length > 8192) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    try {
      const response = await fetchImpl(new URL('/auth/v1/user', base), {
        method: 'GET',
        headers: { apikey: anonKey, Authorization: 'Bearer ' + match[1] }
      });
      if (!response || !response.ok) {
        return res.status(401).json({ error: 'Authentication required.' });
      }
      const user = await response.json();
      if (!user || typeof user.id !== 'string' || !user.id.trim()) {
        return res.status(401).json({ error: 'Authentication required.' });
      }
      req.auth = { userId: user.id };
      return next();
    } catch {
      return res.status(503).json({ error: 'Authentication service is temporarily unavailable.' });
    }
  }

  function requireAdmin(req, res, next) {
    const userId = req && req.auth && req.auth.userId;
    if (typeof userId !== 'string' || !admins.has(userId)) {
      return res.status(403).json({ error: 'Administrator access required.' });
    }
    return next();
  }

  return { requireAuth, requireAdmin, isAdmin: userId => typeof userId === 'string' && admins.has(userId) };
}

module.exports = { createSupabaseAuthMiddleware, parseAdminIds };

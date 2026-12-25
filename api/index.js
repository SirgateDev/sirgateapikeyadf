// One function for every route, so all routes share the same instance memory.
import { store } from '../lib/store.js';
import * as auth from '../lib/auth.js';
import * as keys from '../lib/keys.js';

const send = (res, status, data) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
};
const fail = (res, status, message) => send(res, status, { success: false, message });
const allow = (req, res, methods) => methods.includes(req.method) ||
  (res.setHeader('Allow', methods.join(', ')), fail(res, 405, 'Method not allowed'), false);

export default async function handler(req, res) {
  try {
    const query = req.query || {};
    const [a = '', id, action] = String(query.route || '').split('/').filter(Boolean);
    const who = auth.ip(req);

    if (a === 'validate') {
      if (!allow(req, res, ['GET'])) return;
      const { checkKey, device_id } = query;
      if (checkKey === undefined && device_id === undefined) return send(res, 200, { success: true, message: 'Sirgate Key Manager. Dashboard: /dashboard' });
      if (auth.limited('v:' + who, 60, 60e3)) return fail(res, 429, 'Too many requests');
      if (typeof checkKey !== 'string' || !/^[a-f0-9]{64}$/i.test(checkKey) ||
          typeof device_id !== 'string' || !/^[\w.:-]{1,128}$/.test(device_id)) {
        store.statistics.totalRequests++; store.statistics.failedRequests++;
        return fail(res, 400, 'Invalid checkKey or device_id');
      }
      return send(res, ...keys.validate(checkKey, device_id));
    }
    if (a === 'health') return allow(req, res, ['GET']) && send(res, 200, { success: true, status: 'ok', uptime: process.uptime() });

    let body = {};
    if (req.method === 'POST') {
      if (!String(req.headers['content-type']).startsWith('application/json')) return fail(res, 415, 'Send application/json');
      try { body = req.body || {}; } catch { return fail(res, 400, 'Malformed JSON'); }
    }
    if (a === 'auth' && id === 'login') {
      if (!allow(req, res, ['POST'])) return;
      if (auth.limited('l:' + who, 5, 15 * 60e3)) return fail(res, 429, 'Too many attempts. Try again in 15 minutes');
      const csrf = auth.login(res, body.password);
      return csrf ? send(res, 200, { success: true, csrf }) : fail(res, 401, 'Wrong password');
    }

    const s = auth.session(req);
    if (!s) return fail(res, 401, 'Login required');
    if (req.method !== 'GET' && !auth.csrfOk(req, s)) return fail(res, 403, 'Invalid CSRF token');

    if (a === 'auth' && id === 'session') return allow(req, res, ['GET']) && send(res, 200, { success: true, csrf: s.csrf });
    if (a === 'auth' && id === 'logout') {
      if (!allow(req, res, ['POST'])) return;
      auth.logout(req, res); return send(res, 200, { success: true });
    }
    if (a === 'stats') {
      if (!allow(req, res, ['GET'])) return;
      const all = keys.list();
      return send(res, 200, { success: true, stats: {
        totalKeys: all.length,
        activeKeys: all.filter(k => k.status === 'Active').length,
        usedKeys: all.filter(k => k.deviceId).length,
        unusedKeys: all.filter(k => !k.deviceId).length,
        revokedKeys: all.filter(k => k.revoked).length,
        expiredKeys: all.filter(k => k.status === 'Expired').length,
        ...store.statistics
      } });
    }
    if (a === 'activity') return allow(req, res, ['GET']) && send(res, 200, { success: true, activity: store.activity });

    if (a === 'keys' && !id) {
      if (!allow(req, res, ['GET', 'POST'])) return;
      if (req.method === 'GET') return send(res, 200, { success: true, keys: keys.list() });
      const { count = 1, days = 0 } = body;
      if (!Number.isInteger(count) || count < 1 || count > 50 || !keys.validDays(days)) return fail(res, 400, 'count 1-50, days 0-3650');
      const made = keys.create(count, days);
      return made ? send(res, 201, { success: true, keys: made.map(k => ({ id: k.id, key: k.key, expiresAt: k.expiresAt })) })
        : fail(res, 409, 'Limit of 1000 keys reached');
    }
    if (a === 'keys') {
      const k = store.apiKeys.get(id);
      const method = !action ? 'DELETE' : action === 'history' ? 'GET' : 'POST';
      if (!allow(req, res, [method])) return;
      if (!k) return fail(res, 404, 'Key not found');
      if (method === 'GET') return send(res, 200, { success: true, history: k.history });
      if (method === 'DELETE') { store.apiKeys.delete(id); keys.record(null, true, 'deleted ' + id); }
      else if (!keys.act(k, action, body)) return fail(res, 400, 'Invalid action or value');
      return send(res, 200, { success: true });
    }
    return fail(res, 404, 'Not found');
  } catch (error) {
    console.error('Request failed:', error.name);
    return fail(res, 500, 'Internal server error');
  }
}

import crypto from 'node:crypto';
import { store } from './store.js';

const DAY = 864e5;
export const expired = k => !!k.expiresAt && Date.parse(k.expiresAt) <= Date.now();
export const validDays = d => Number.isInteger(d) && d >= 0 && d <= 3650;
const expiry = days => days ? new Date(Date.now() + days * DAY).toISOString() : null; // 0 = never

export function record(k, ok, event, device = null) {
  const entry = { at: new Date().toISOString(), ok, event, device, keyId: k?.id ?? null };
  if (k) { k.history.unshift(entry); k.history.length = Math.min(k.history.length, 50); }
  store.activity.unshift(entry); store.activity.length = Math.min(store.activity.length, 100);
}
export function create(count, days) {
  if (store.apiKeys.size + count > 1000) return null;
  return Array.from({ length: count }, () => {
    let key;
    do key = crypto.randomBytes(32).toString('hex');
    while ([...store.apiKeys.values()].some(k => k.key === key));
    const k = { id: crypto.randomUUID(), key, revoked: false, deviceId: null, createdAt: new Date().toISOString(),
      expiresAt: expiry(days), lastUsed: null, resets: 0, history: [] };
    store.apiKeys.set(k.id, k);
    record(k, true, 'created');
    return k;
  });
}
export const list = () => [...store.apiKeys.values()].map(({ history, ...k }) =>
  ({ ...k, status: k.revoked ? 'Revoked' : expired(k) ? 'Expired' : 'Active' }));

// Synchronous, so two requests in one instance cannot both bind a key.
export function validate(input, device) {
  const s = store.statistics; s.totalRequests++;
  const k = [...store.apiKeys.values()].find(x => x.key === input.toLowerCase());
  const fail = (status, message) => { s.failedRequests++; record(k, false, message, device); return [status, { success: false, message }]; };
  if (!k) return fail(404, 'Key not found');
  k.lastUsed = new Date().toISOString();
  if (k.revoked) return fail(403, 'Key has been revoked');
  if (expired(k)) return fail(403, 'Key has expired');
  if (k.deviceId && k.deviceId !== device) return fail(409, 'Key already bound to another device');
  const event = k.deviceId ? 'validated' : 'device bound';
  k.deviceId = device;
  s.successfulRequests++; record(k, true, event, device);
  return [200, { success: true, message: 'Key validated successfully', device_id: device, expires_at: k.expiresAt }];
}
export function act(k, action, body) {
  if (action === 'reset') { record(k, true, 'device reset', k.deviceId); k.deviceId = null; k.resets++; return true; }
  if (action === 'revoke' || action === 'activate') k.revoked = action === 'revoke';
  else if (action === 'expiry' && validDays(body.days)) k.expiresAt = expiry(body.days);
  else return false;
  record(k, true, action);
  return true;
}

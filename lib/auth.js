import crypto from 'node:crypto';
import { store } from './store.js';

const DASHBOARD_PASSWORD = 'sirgatekeydash'; // prototype only
const TTL = 3600e3;
const hash = v => crypto.createHash('sha256').update(String(v)).digest();
const equal = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));
const sid = req => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
export const ip = req => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '?').split(',')[0].trim();

export function limited(bucket, max, ms) {
  const now = Date.now();
  if (store.limits.size > 5000) store.limits.clear(); // bound memory
  let l = store.limits.get(bucket);
  if (!l || l.until < now) store.limits.set(bucket, l = { n: 0, until: now + ms });
  return ++l.n > max;
}
const cookie = (value, age) => `sid=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`;

export function login(res, password) {
  if (typeof password !== 'string' || !equal(password, DASHBOARD_PASSWORD)) return null;
  for (const [k, s] of store.sessions) if (s.expires < Date.now()) store.sessions.delete(k);
  const id = crypto.randomBytes(32).toString('hex');
  const csrf = crypto.randomBytes(32).toString('hex');
  store.sessions.set(id, { csrf, expires: Date.now() + TTL });
  res.setHeader('Set-Cookie', cookie(id, TTL / 1000));
  return csrf;
}
export function session(req) {
  const s = store.sessions.get(sid(req));
  return s && s.expires > Date.now() ? s : null;
}
export const csrfOk = (req, s) => equal(req.headers['x-csrf-token'] || '', s.csrf);
export function logout(req, res) {
  store.sessions.delete(sid(req));
  res.setHeader('Set-Cookie', cookie('', 0));
}

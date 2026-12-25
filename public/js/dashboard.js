const $ = id => document.getElementById(id);
let csrf = '', data = [];
const shown = new Set();
const time = v => v ? new Date(v).toLocaleString() : '-';
const el = (tag, text, cls) => { const n = document.createElement(tag); n.textContent = text ?? ''; if (cls) n.className = cls; return n; };
const button = (text, fn) => { const b = el('button', text); b.onclick = () => run(fn); return b; };
const view = on => { $('app').hidden = !on; $('login').hidden = on; };
const run = async fn => { try { $('msg').textContent = ''; await fn(); } catch (e) { $('msg').textContent = e.message; } };

async function api(path, method = 'GET', body) {
  const res = await fetch('/api/' + path, { method, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: method === 'POST' ? JSON.stringify(body || {}) : undefined });
  const out = await res.json();
  if (res.status === 401) view(false);
  if (!res.ok) throw new Error(out.message);
  return out;
}
const line = e => el('li', `${time(e.at)} | ${e.ok ? 'OK' : 'Failed'} | ${e.event} | key ${e.keyId?.slice(0, 8) ?? '-'} | ${e.device ?? '-'}`);

async function load() {
  const [{ stats }, { keys }, { activity }] = await Promise.all([api('stats'), api('keys'), api('activity')]);
  data = keys;
  const names = { totalKeys: 'Total keys', activeKeys: 'Active keys', usedKeys: 'Used keys', unusedKeys: 'Unused keys', revokedKeys: 'Revoked keys', expiredKeys: 'Expired keys', totalRequests: 'Total API requests', successfulRequests: 'Successful requests', failedRequests: 'Failed requests' };
  $('cards').replaceChildren(...Object.entries(names).map(([k, label]) => { const c = el('div', '', 'card'); c.append(el('b', stats[k]), el('span', label)); return c; }));
  $('log').replaceChildren(...activity.map(line));
  $('logTitle').textContent = 'Recent activity'; $('all').hidden = true;
  $('recent').replaceChildren(...keys.filter(k => k.lastUsed).sort((a, b) => b.lastUsed.localeCompare(a.lastUsed)).slice(0, 5).map(k => el('li', `${k.id.slice(0, 8)} | ${time(k.lastUsed)}`)));
  render();
}
function render() {
  $('rows').replaceChildren(...data.map(k => {
    const tr = el('tr'), actions = el('td');
    const change = (action, body) => async () => { await api(`keys/${k.id}/${action}`, 'POST', body); await load(); };
    const id = el('td', k.id.slice(0, 8)); id.title = k.id;
    tr.append(id, el('td', shown.has(k.id) ? k.key : '••••••••' + k.key.slice(-4), 'key'), el('td', k.status), el('td', k.deviceId ?? '-'), el('td', time(k.createdAt)), el('td', k.expiresAt ? time(k.expiresAt) : 'Never'), el('td', time(k.lastUsed)), actions);
    actions.append(
      button('Copy', async () => { await navigator.clipboard.writeText(k.key); $('msg').textContent = 'Copied'; }),
      button(shown.has(k.id) ? 'Hide' : 'Reveal', () => { shown.has(k.id) ? shown.delete(k.id) : shown.add(k.id); render(); }),
      button('History', async () => { const { history } = await api(`keys/${k.id}/history`); $('log').replaceChildren(...history.map(line)); $('logTitle').textContent = `History for ${k.id.slice(0, 8)} (${k.resets} resets)`; $('all').hidden = false; location.hash = 'activity'; }),
      button('Set expiry', async () => { const v = prompt('Days from now (0 = never)', '30'); if (v?.trim()) await change('expiry', { days: Number(v) })(); }),
      button('Reset device', async () => { if (confirm('Unbind this device?')) await change('reset')(); }),
      button(k.revoked ? 'Activate' : 'Revoke', change(k.revoked ? 'activate' : 'revoke')),
      button('Delete', async () => { if (confirm('Delete this key?')) { await api('keys/' + k.id, 'DELETE'); await load(); } }));
    return tr;
  }));
}
$('login').onsubmit = e => { e.preventDefault(); run(async () => { ({ csrf } = await api('auth/login', 'POST', { password: $('password').value })); $('password').value = ''; view(true); await load(); }); };
$('create').onsubmit = e => { e.preventDefault(); run(async () => { const { keys } = await api('keys', 'POST', { count: Number($('count').value), days: Number($('days').value) }); $('freshList').textContent = keys.map(k => k.key).join('\n'); $('fresh').hidden = false; await load(); }); };
const clearFresh = () => { $('fresh').hidden = true; $('freshList').textContent = ''; };
$('dismiss').onclick = clearFresh;
$('all').onclick = () => run(load);
$('logout').onclick = () => run(async () => { await api('auth/logout', 'POST'); csrf = ''; data = []; clearFresh(); render(); view(false); });
addEventListener('hashchange', () => { if (csrf && location.hash !== '#activity') run(load); });
run(async () => { try { ({ csrf } = await api('auth/session')); } catch { return view(false); } view(true); await load(); });

// RidePack server: serves the app and relays positions between riders in the same ride.
// Nothing is saved to disk; a restart clears all rides (phones rejoin automatically).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const page = path.join(__dirname, 'index.html');
// App icon and install settings (kept inline so there are no extra files to upload)
const assets = {
  '/manifest.webmanifest': ['application/manifest+json', JSON.stringify({
    name: 'RidePack', short_name: 'RidePack', id: '/', start_url: '/', scope: '/',
    display: 'standalone', orientation: 'portrait', background_color: '#111111', theme_color: '#111111',
    icons: [192, 512].flatMap(n => ['any', 'maskable'].map(purpose => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose })))
  })],
  '/icon-192.png': ['image/png', Buffer.from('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', 'base64')],
  '/icon-512.png': ['image/png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAgAAAAIACAIAAAB7GkOtAABCCElEQVR42u3deZhc1Xku+vdba+9dVV1d3S2puzWBLSRBhA0WgwALhCTLgEBY4DyJz5PkCjgx19wcuGrF9sV2fE+mkxzHMUmwpJg4duIcC85JntjnuWEws9toQA2xmAy2ZFmTHRBSD1IPVV1Ve++11v1jtxohtQSq7upJ7+8PP3Zbqq4uSd+79hq+Je4uEBHRWUjxIyAiYgAQEREDgIiIGABERMQAICIiBgARETEAiIiIAUBERAwAIiJiABAREQOAiIgYAERExAAgIiIGABERMQCIiIgBQEREDAAiImIAEBERA4CIiBgARETEACAiIgYAERExAIiIiAFARMQAICIiBgARETEAiIiIAUBERAwAIiJiABAREQOAiIgYAERExAAgIiIGABERMQCIiIgBQEREDAAiImIAEBERA4CIiBgARETEACAiIgYAERExAIiIiAFAREQMACIiYgAQEREDgIiIAUBERAwAIiJiABAREQOAiIgYAERExAAgIiIGABERMQCIiIgBQEREDAAiImIAEBERA4CIiBgARETEACAiIgYAERExAIiIiAFAREQMACIiYgAQEREDgIiIGABERMQAICIiBgARETEAiIgYAERExAAgIiIGABERMQCIiIgBQEREDAAiImIAEBERA4CIiBgARETEACAiIgYAERExAIiIiAFAREQMACIiYgAQEREDgIiIGABERMQAICIiBgARETEAiIiIAUBERAwAIiJiABARneU8fgRE9D45wDm4Y/99SHLsP0Xe+Z/EACCiCVnuHSCAFohANKAAByhAhsqBwXwwgIN1sACSXy7MAwYAEY3vum8dkFR8DehjhT7G0VA6SuqtfuUr90a3d6QsnnonApyDr9zlUw2A+sDNqTV1ntMBVFL1DWBh7EB2KEYBA4CIxlXdF0BpaA0I4hBvF9QrXd4bvXpXj/5VXh3oV4VIukPRgtDCJY8G7xYoOCCjXX3gZqbtubX24nozt9Ze0Rh/IGtrUg4CGDgD45gEY0zcXfwQiFj3oTTgAQ5v9akdXd6Tb/s/7vTeLKiussQOWuAJAu2S/+JOvYHEAgIYB+MQWYksYgcBpgRuRsYunGpumhVdMS1e0GCgAQMXwwKKs0MMACIa5dKvBfAAwVt9qvWQ/9ib/rZ273BJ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4Qvm5szHZsQ3nxPeMCMK0kAEY955HSIiBgDGz4yQAsQHFEyIHV1e6yH/hU7vjR7dXpJiLMnywIkHCATGwjkohUChKWXn5eyVjfHS6dHS5jiXSWIBsYVWLP1ExADAuF4ftkmV9wAFGPSUZW9ev5lXP+3RzuGlIzpy72zbMQ4LG+IaHx/M2rk5c0GtaUw7+IADYhgLgKN+ImIATLQHAgcoQCkMtGdLqrjFELt2BbDJb4OzMG5gBZh1n4jAXkAT8dTYsQsg4SK4Y7P/Jy/fWgBuYC9/UvQn0B1kRMQAoPfY2IPTH9tjxSci8CQwERExAIiIiAFAREQMACIiYgAQEREDgIiIGABERAwAIiJiABAREQOAiIgYAERExAAgIiIGABERMQCIiIgBQEREDAAiImIAEBERA4CIiBgARETEACAiIgYAERExAIiIiAFAREQMACIiYgAQEREDgIiIGABERMQAICIiBgARETEAiIgYAERExAAgIiIGABERMQCIiIgBQEREDAAiImIAEBERA4CIiBgARETEACAiIgYAERExAIiIiAFAREQMACIiYgAQEREDgIiIGABERMQAICIiBgARETEAiIiIAUBERAwAIiJiABAREQOAiIgBQEREDAAiImIAEBERA4CIiBgARETEACAiIgYAERExAIiIiAFAREQMACIiYgAQEREDgIiIGABERMQAICIiBgARETEAiIiIAUBERAwAIiJiABAREQOAiIgYAERExAAgIiIGABERA4CIiBgARETEACAiIgYAERExAIiIiAFAREQMACIiYgAQEREDgIiIGABERMQAICIiBgARETEAiIiIAUBERAwAIiJiABAREQOAiIgYAERExAAgIiIGABERMQCIiIgBQEREDAAiImIAEBExAIiIiAFAREQMACIiYgAQEREDgIiIGABERMQAICIiBgARETEAiIiIAUBERAwAIiJiABAREQOAiIgYAERExAAgIqJq+P8BiLO5BlCgURAAAAAASUVORK5CYII=', 'base64')]
};

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (Object.hasOwn(assets, url)) {
    res.writeHead(200, { 'Content-Type': assets[url][0] });
    return res.end(assets[url][1]);
  }
  if (url === '/sw.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(SW);
  }
  if (url === '/pending' && req.method === 'POST') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 4096) req.destroy(); });
    req.on('end', () => {
      let list = [];
      try { list = pending(body); } catch {}
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(list));
    });
    return;
  }
  if (url === '/track') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 65536) req.destroy(); });
    req.on('end', () => {
      try { track(new URL(req.url, 'http://x').searchParams, body); } catch {}
      res.writeHead(200); res.end('OK');
    });
    return;
  }
  if (url !== '/') { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(page).pipe(res);
});

const rides = new Map(); // code -> { riders: Map(id -> rider), meet }
const wss = new WebSocketServer({ server, maxPayload: 2048 });
const num = (v, min, max) => typeof v === 'number' && v >= min && v <= max;
const point = m => num(m.lat, -90, 90) && num(m.lng, -180, 180);

const BG_FRESH = 180e3; // a background tracker counts as online this long after its last report

// ---- Notifications that arrive while the app is closed (Web Push) ----
const crypto = require('crypto');
const vapid = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const jwk = vapid.publicKey.export({ format: 'jwk' });
const PUSH_KEY = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
// Only real browser push services, so nobody can make this server call other addresses
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const pushAllowed = url => {
  try { const u = new URL(url); return u.protocol === 'https:' && !u.port && PUSH_HOSTS.test(u.hostname); } catch { return false; }
};
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');

const TEXT = {
  en: { sos: '🆘 {n} needs help', ok: '✅ {n}: alert ended', fuel: '⛽ {n} needs fuel', break: '☕ {n} is taking a break', problem: '🔧 {n} has a problem', gap: '📏 {n} is {d} from the last rider ({l})', meet: '📍 New meeting point set', stop: '✋ {n}: Stop!', gather: '🤝 {n}: Regroup!', attention: '⚠️ {n}: Watch out!' },
  fr: { sos: '🆘 {n} a besoin d’aide', ok: '✅ {n} : alerte terminée', fuel: '⛽ {n} a besoin d’essence', break: '☕ {n} fait une pause', problem: '🔧 {n} a un problème', gap: '📏 {n} est à {d} du dernier motard ({l})', meet: '📍 Nouveau point de rendez-vous', stop: '✋ {n} : Arrêtez-vous !', gather: '🤝 {n} : Regroupez-vous !', attention: '⚠️ {n} : Attention !' },
  ar: { sos: '🆘 {n} يحتاج إلى المساعدة', ok: '✅ {n}: انتهى التنبيه', fuel: '⛽ {n} يحتاج إلى وقود', break: '☕ {n} في استراحة', problem: '🔧 {n} لديه مشكلة', gap: '📏 {n} يبعد {d} عن آخر دراج ({l})', meet: '📍 تم تحديد نقطة تجمع جديدة', stop: '✋ {n}: توقفوا', gather: '🤝 {n}: تجمعوا', attention: '⚠️ {n}: انتبهوا' }
};

// The push itself is empty: the phone then asks /pending for the text
function push(r, type, tag, vars = {}) {
  if (!r.sub) return;
  const body = TEXT[r.lang || 'en'][type].replace(/\{(\w)\}/g, (_, k) => vars[k]);
  r.queue = [...(r.queue || []).filter(q => q.tag !== tag), { tag, body, urgent: type === 'sos' || type === 'stop', lang: r.lang || 'en' }].slice(-5);
  const url = r.sub;
  const data = b64({ typ: 'JWT', alg: 'ES256' }) + '.' +
    b64({ aud: new URL(url).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: 'https://ridepack-kenitra.bonto.page' });
  const sig = crypto.sign('sha256', Buffer.from(data), { key: vapid.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  fetch(url, { method: 'POST', headers: { TTL: '600', Urgency: 'high', Authorization: `vapid t=${data}.${sig}, k=${PUSH_KEY}` }, signal: AbortSignal.timeout(10000) })
    .then(res => { if ((res.status === 404 || res.status === 410) && r.sub === url) r.sub = null; })
    .catch(() => {});
}
const tellOthers = (ride, from, type, tag) => {
  for (const [id, r] of ride.riders) if (id !== from) push(r, type, tag, { n: ride.riders.get(from)?.name });
};

function metres(a, b) {
  return Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(a.lat * Math.PI / 180)) * 111320;
}
// Same rule as on screen: the last rider is the sweep, or else the farthest from the leader
function checkGap(ride) {
  const now = Date.now();
  const live = [...ride.riders].filter(([, r]) => r.lat != null && now - r.seen < 60e3);
  const leader = [...ride.riders.values()].find(r => r.leader && r.lat != null);
  const last = live.find(([id]) => id === ride.sweep) ||
    (leader && live.filter(([, r]) => !r.leader).sort((a, b) => metres(b[1], leader) - metres(a[1], leader))[0]);
  if (!last) return;
  const ahead = live.filter(x => x !== last).sort((a, b) => metres(b[1], last[1]) - metres(a[1], last[1]))[0];
  if (!ahead) return;
  const gap = metres(ahead[1], last[1]);
  for (const r of ride.riders.values()) {
    const limit = r.gap || 1000;
    if (gap > limit && !r.stretched) {
      r.stretched = true;
      push(r, 'gap', 'gap', { n: ahead[1].name, l: last[1].name, d: (gap / 1000).toFixed(1) + ' km' });
    } else if (gap < limit * 0.9) r.stretched = false;
  }
}

function pending(body) {
  const { endpoint } = JSON.parse(body);
  if (typeof endpoint !== 'string') return [];
  for (const ride of rides.values()) for (const r of ride.riders.values()) if (r.sub === endpoint) {
    const q = r.queue || [];
    r.queue = [];
    return q;
  }
  return [];
}

const SW = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('push', e => e.waitUntil((async () => {
  const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  let list = [];
  try {
    const sub = await self.registration.pushManager.getSubscription();
    list = await (await fetch('/pending', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) })).json();
  } catch {}
  // The open app already shows and speaks its own alerts
  if (windows.some(w => w.visibilityState === 'visible')) return;
  if (!list.length) list = [{ tag: 'ride', body: 'RidePack' }];
  await Promise.all(list.map(a => self.registration.showNotification('RidePack', {
    body: a.body, tag: a.tag, renotify: true, icon: '/icon-192.png', badge: '/icon-192.png',
    lang: a.lang, dir: a.lang === 'ar' ? 'rtl' : 'auto',
    requireInteraction: !!a.urgent, vibrate: a.urgent ? [600, 200, 600, 200, 600] : [300, 150, 300]
  })));
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(w => w[0] ? w[0].focus() : clients.openWindow('/')));
});`;

function moveRider(r, lat, lng) {
  // "Moved" means more than about 40 m from where the rider was last counted as moving
  const a = r.anchor;
  if (!a || Math.hypot(lat - a.lat, (lng - a.lng) * Math.cos(lat * Math.PI / 180)) * 111320 > 40) {
    r.anchor = { lat, lng }; r.movedAt = Date.now();
  }
  Object.assign(r, { lat, lng, seen: Date.now() });
}

// Background positions from Traccar Client: query or form fields, or JSON
function track(params, body) {
  let fields = Object.fromEntries(params), json;
  try { json = JSON.parse(body); } catch { for (const [k, v] of new URLSearchParams(body)) fields[k] = v; }
  if (json && typeof json === 'object') {
    const list = Array.isArray(json.location) ? json.location : [json.location];
    const loc = list[list.length - 1] || {};
    fields = { ...fields, id: json.device_id ?? fields.id, lat: loc.coords?.latitude, lon: loc.coords?.longitude, timestamp: loc.timestamp };
  }
  const key = fields.id ?? fields.deviceid ?? fields.device_id;
  if (typeof key !== 'string' || !/^[a-z0-9]{8,32}$/.test(key)) return;
  const lat = parseFloat(fields.lat), lng = parseFloat(fields.lon ?? fields.lng);
  if (!point({ lat, lng })) return;
  // Positions buffered while offline are old news: skip anything over 5 minutes
  const when = /^\d+$/.test(fields.timestamp) ? fields.timestamp * (fields.timestamp < 1e12 ? 1000 : 1) : Date.parse(fields.timestamp);
  if (Date.now() - when > 300e3) return;
  for (const [code, ride] of rides) for (const r of ride.riders.values()) if (r.key === key) {
    if (when < r.fixAt) continue;
    r.fixAt = when || Date.now(); r.bgAt = Date.now();
    moveRider(r, lat, lng);
    checkGap(ride);
    broadcast(code);
  }
}

function broadcast(code) {
  const ride = rides.get(code);
  if (!ride) return;
  const now = Date.now();
  const riders = [...ride.riders].map(([id, r]) => ({
    id, name: r.name, lat: r.lat, lng: r.lng, sos: r.sos, status: r.status, leader: r.leader, sweep: ride.sweep === id,
    still: r.movedAt ? Math.round((now - r.movedAt) / 1000) : 0,
    online: r.ws.readyState === 1 || now - (r.bgAt || 0) < BG_FRESH,
    bg: r.bgAt ? Math.round((now - r.bgAt) / 1000) : null, age: r.seen ? Math.round((now - r.seen) / 1000) : null
  }));
  const msg = JSON.stringify({ type: 'state', riders, meet: ride.meet });
  for (const r of ride.riders.values()) if (r.ws.readyState === 1) r.ws.send(msg);
}

wss.on('connection', ws => {
  let code, id;
  ws.alive = true;
  ws.on('pong', () => (ws.alive = true));
  ws.on('error', () => {});
  ws.on('message', data => {
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m) return;
    if (m.type === 'join' && !code) {
      if (!/^[A-Z0-9]{6}$/.test(m.code) || !/^[a-z0-9]{8,32}$/.test(m.id)) return;
      let ride = rides.get(m.code);
      if (!ride) rides.set(m.code, (ride = { riders: new Map(), meet: null }));
      const old = ride.riders.get(m.id);
      if (!old && ride.riders.size >= 50) return ws.close(4000, 'Ride full');
      code = m.code; id = m.id;
      const leader = old ? old.leader : ![...ride.riders.values()].some(r => r.leader);
      const key = /^[a-z0-9]{16,32}$/.test(m.key) ? m.key : undefined;
      ride.riders.set(id, { ...old, ws, leader, key, name: String(m.name || 'Rider').slice(0, 20) });
      if (old && old.resolved) { ride.riders.get(m.id).resolved = false; ws.send('{"type":"resolved"}'); }
      ws.send(JSON.stringify({ type: 'push', key: PUSH_KEY }));
      return broadcast(code);
    }
    const ride = rides.get(code);
    const me = ride && ride.riders.get(id);
    if (!me || me.ws !== ws) return;
    if (m.type === 'pos' && point(m)) { moveRider(me, m.lat, m.lng); checkGap(ride); }
    else if (m.type === 'sub') {
      if (typeof m.endpoint !== 'string' || m.endpoint.length > 1000 || !pushAllowed(m.endpoint)) me.sub = null;
      else {
        // One phone, one rider: drop it from any earlier ride
        for (const other of rides.values()) for (const r of other.riders.values()) if (r.sub === m.endpoint) r.sub = null;
        me.sub = m.endpoint;
      }
      me.lang = Object.hasOwn(TEXT, m.lang) ? m.lang : 'en';
      me.gap = [500, 1000, 2000].includes(m.gap) ? m.gap : 1000;
      return;
    }
    else if (m.type === 'sweep') {
      if (!me.leader || m.rider === id || !ride.riders.has(m.rider)) return;
      ride.sweep = ride.sweep === m.rider ? null : m.rider;
    }
    else if (m.type === 'cmd') {
      // A quick call to the whole group: at most one every 3 seconds per rider
      if (!['stop', 'gather', 'attention'].includes(m.cmd) || Date.now() - (me.cmdAt || 0) < 3000) return;
      me.cmdAt = Date.now();
      const out = JSON.stringify({ type: 'cmd', cmd: m.cmd, name: me.name });
      for (const [other, r] of ride.riders) if (other !== id && r.ws.readyState === 1) r.ws.send(out);
      tellOthers(ride, id, m.cmd, 'cmd' + id);
      return;
    }
    else if (m.type === 'sos') {
      if (me.sos !== !!m.on) tellOthers(ride, id, m.on ? 'sos' : 'ok', 'sos' + id);
      me.sos = !!m.on;
    }
    else if (m.type === 'status') {
      const value = ['fuel', 'break', 'problem'].includes(m.value) ? m.value : null;
      if (value !== (me.status || null)) {
        if (value) tellOthers(ride, id, value, 'status' + id);
        else if (me.status) tellOthers(ride, id, 'ok', 'status' + id);
      }
      me.status = value;
    }
    else if (m.type === 'resolve') {
      // Only the leader can clear another rider's SOS or problem
      const r = me.leader && ride.riders.get(m.rider);
      if (!r) return;
      if (r.sos) tellOthers(ride, m.rider, 'ok', 'sos' + m.rider);
      if (r.status) tellOthers(ride, m.rider, 'ok', 'status' + m.rider);
      r.sos = false; r.status = null;
      if (r.ws.readyState === 1) r.ws.send('{"type":"resolved"}');
      else r.resolved = true; // tell them when they reconnect
    }
    else if (m.type === 'meet') {
      ride.meet = point(m) ? { lat: m.lat, lng: m.lng } : null;
      if (ride.meet) tellOthers(ride, id, 'meet', 'meet');
    }
    else if (m.type === 'leave') {
      ride.riders.delete(id); ws.close();
      const next = ride.riders.values().next().value;
      if (me.leader && next) next.leader = true;
    }
    else return;
    broadcast(code);
  });
  ws.on('close', () => broadcast(code));
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false; ws.ping();
  }
  // Forget rides where everyone has been gone for 12 hours
  for (const [code, ride] of rides) {
    const active = [...ride.riders.values()].some(r => r.ws.readyState === 1 || Date.now() - (r.bgAt || 0) < BG_FRESH);
    if (active) { ride.idle = 0; broadcast(code); }
    else if (!ride.idle) ride.idle = Date.now();
    else if (Date.now() - ride.idle > 12 * 3600e3) rides.delete(code);
  }
}, 15000);

server.listen(process.env.PORT || 3000, () => console.log('RidePack running'));

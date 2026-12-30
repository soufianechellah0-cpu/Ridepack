// RidePack server: serves the app and relays positions between riders in the same ride.
// Nothing is saved to disk; a restart clears all rides (phones rejoin automatically).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const page = path.join(__dirname, 'index.html');
const server = http.createServer((req, res) => {
  if (req.url.split('?')[0] !== '/') { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(page).pipe(res);
});

const rides = new Map(); // code -> { riders: Map(id -> rider), meet }
const wss = new WebSocketServer({ server, maxPayload: 2048 });
const num = (v, min, max) => typeof v === 'number' && v >= min && v <= max;
const point = m => num(m.lat, -90, 90) && num(m.lng, -180, 180);

function broadcast(code) {
  const ride = rides.get(code);
  if (!ride) return;
  const now = Date.now();
  const riders = [...ride.riders].map(([id, r]) => ({
    id, name: r.name, lat: r.lat, lng: r.lng, sos: r.sos, leader: r.leader,
    online: r.ws.readyState === 1, age: r.seen ? Math.round((now - r.seen) / 1000) : null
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
      ride.riders.set(id, { ...old, ws, leader, name: String(m.name || 'Rider').slice(0, 20) });
      return broadcast(code);
    }
    const ride = rides.get(code);
    const me = ride && ride.riders.get(id);
    if (!me || me.ws !== ws) return;
    if (m.type === 'pos' && point(m)) Object.assign(me, { lat: m.lat, lng: m.lng, seen: Date.now() });
    else if (m.type === 'sos') me.sos = !!m.on;
    else if (m.type === 'meet') ride.meet = point(m) ? { lat: m.lat, lng: m.lng } : null;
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
    const active = [...ride.riders.values()].some(r => r.ws.readyState === 1);
    if (active) { ride.idle = 0; broadcast(code); }
    else if (!ride.idle) ride.idle = Date.now();
    else if (Date.now() - ride.idle > 12 * 3600e3) rides.delete(code);
  }
}, 15000);

server.listen(process.env.PORT || 3000, () => console.log('RidePack running'));

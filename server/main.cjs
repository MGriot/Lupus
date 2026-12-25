// Local server: serves the game page and relays messages between the host page and the other devices.
// No dependencies. Runs with Node (npm start) or as a packaged Windows program.
'use strict';
const http = require('node:http');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
const CSP = "default-src 'self'; connect-src 'self' ws:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const MAX_CLIENTS = 48;
const isLoopback = (a) => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';

/** Private IPv4 addresses other devices can use, most likely first. */
function addresses() {
  const kind = (n) => (/bluetooth|bt-pan|bnep/i.test(n) ? 'bluetooth' : /wi-?fi|wlan|wireless/i.test(n) ? 'wifi'
    : /local area connection\*|connessione alla rete locale.*\*/i.test(n) ? 'hotspot'
      : /vethernet|virtual|vmware|vbox|docker|wsl|tailscale|zerotier|tun|tap/i.test(n) ? 'virtual' : 'lan');
  const order = ['hotspot', 'wifi', 'lan', 'bluetooth', 'virtual'];
  return Object.entries(os.networkInterfaces())
    .flatMap(([name, list]) => list.filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
      .map((a) => ({ ip: a.address, kind: a.address === '192.168.137.1' ? 'hotspot' : kind(name) }))) // fixed address of the Windows hotspot
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

/** Minimal RFC 6455 connection for small text messages. */
class Socket {
  constructor(raw, limit) {
    Object.assign(this, { raw, limit, buf: Buffer.alloc(0), parts: [], size: 0, open: true, seen: Date.now(), onmessage() {}, onclose() {} });
    raw.setNoDelay(true);
    raw.on('data', (d) => { try { this.read(d); } catch { this.close(); } });
    raw.on('close', () => this.end());
    raw.on('error', () => this.end());
  }
  end() { if (this.open) { this.open = false; this.raw.destroy(); this.onclose(); } }
  close() { if (this.open) { this.frame(8, Buffer.alloc(0)); this.raw.end(); this.end(); } }
  send(obj) { if (this.open) this.frame(1, Buffer.from(JSON.stringify(obj))); }
  frame(op, data) {
    const n = data.length;
    const head = n < 126 ? Buffer.from([0x80 | op, n])
      : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255])
        : Buffer.concat([Buffer.from([0x80 | op, 127, 0, 0, 0, 0]), Buffer.from([n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255])]);
    this.raw.write(Buffer.concat([head, data]));
  }
  read(chunk) {
    this.seen = Date.now();
    this.buf = Buffer.concat([this.buf, chunk]);
    while (this.open && this.buf.length >= 2) {
      const b = this.buf, fin = b[0] & 0x80, op = b[0] & 15;
      let n = b[1] & 127, at = 2;
      if (!(b[1] & 0x80)) throw new Error('unmasked');
      if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); at = 4; }
      else if (n === 127) { if (b.length < 10) return; n = Number(b.readBigUInt64BE(2)); at = 10; }
      if (n + this.size > this.limit) throw new Error('too big');
      if (b.length < at + 4 + n) return;
      const data = Buffer.from(b.subarray(at + 4, at + 4 + n));
      for (let i = 0; i < n; i++) data[i] ^= b[at + (i & 3)];
      this.buf = b.subarray(at + 4 + n);
      if (op === 8) return this.close();
      if (op === 9) { this.frame(10, data); continue; }
      if (op === 10) continue;
      this.parts.push(data);
      this.size += n;
      if (!fin) continue;
      const text = Buffer.concat(this.parts).toString('utf8');
      this.parts = []; this.size = 0;
      this.onmessage(JSON.parse(text));
    }
  }
}

function createServer({ read, key, commands = {} }) {
  let host = null, next = 1;
  const clients = new Map();
  const info = () => ({ t: 'info', port: server.address().port, addresses: addresses(), native: 'windows' });

  const server = http.createServer((req, res) => {
    let name = '..'; // malformed addresses are simply not found
    try { name = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html'; } catch { /* keep */ }
    const body = req.method === 'GET' && !name.includes('..') && !name.includes('\\') ? read(name) : null;
    if (!body) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, {
      'Content-Type': (TYPES[name.split('.').pop()] ?? 'application/octet-stream') + '; charset=utf-8',
      'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store',
    }).end(body);
  });

  server.on('upgrade', (req, raw) => {
    raw.on('error', () => {});
    let url;
    try { url = new URL(req.url, 'http://x'); } catch { raw.destroy(); return; }
    const origin = req.headers.origin;
    const wsKey = req.headers['sec-websocket-key'];
    const sameSite = origin && origin === 'http://' + req.headers.host; // other web pages must not drive the game
    const asHost = url.pathname === '/host';
    const allowed = asHost
      ? isLoopback(req.socket.remoteAddress) && url.searchParams.get('key') === key
      : url.pathname === '/ws' && clients.size < MAX_CLIENTS;
    if (!wsKey || !sameSite || !allowed) { raw.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
    const accept = crypto.createHash('sha1').update(wsKey + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    raw.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const ws = new Socket(raw, asHost ? 1 << 20 : 8192);
    if (asHost) {
      host?.send({ t: 'replaced' }); // the newest window leads; the old one must not fight for it
      host?.close();
      host = ws;
      for (const c of clients.values()) c.close(); // they rejoin by themselves with their key
      ws.onmessage = (m) => {
        if (m.t === 'info') ws.send(info());
        else if (m.t === 'cmd' && Object.hasOwn(commands, m.what)) commands[m.what]();
        else if (m.c) { const c = clients.get(m.c); if (m.close) c?.close(); else c?.send(m.d); }
      };
      ws.onclose = () => { if (host === ws) host = null; };
      ws.send(info());
    } else {
      const id = 'c' + next++;
      clients.set(id, ws);
      ws.onmessage = (d) => { if (host) host.send({ t: 'msg', c: id, d }); else ws.send({ t: 'err', k: 'noHost' }); };
      ws.onclose = () => { clients.delete(id); host?.send({ t: 'close', c: id }); };
    }
  });

  const beat = setInterval(() => {
    for (const c of clients.values()) {
      if (Date.now() - c.seen > 12000) c.end(); else c.frame(9, Buffer.alloc(0));
    }
  }, 4000);
  server.on('close', () => clearInterval(beat));
  return server;
}

function listen(server, port, tries = 10) {
  return new Promise((resolve, reject) => {
    const attempt = (p, left) => {
      server.once('error', (e) => (e.code === 'EADDRINUSE' && left > 0 ? attempt(p + 1, left - 1) : reject(e)));
      server.listen(p, '0.0.0.0', () => { server.removeAllListeners('error'); resolve(p); });
    };
    attempt(port, tries);
  });
}

function reader() {
  let sea = null;
  try { sea = require('node:sea'); } catch { /* plain Node */ }
  if (sea?.isSea()) return (name) => { try { return Buffer.from(sea.getAsset(name)); } catch { return null; } };
  const root = path.join(__dirname, '..', 'web');
  return (name) => {
    const file = path.join(root, name);
    return file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file) : null;
  };
}

function openWindow(url) {
  const edge = ['ProgramFiles(x86)', 'ProgramFiles'].map((v) => process.env[v] && path.join(process.env[v], 'Microsoft/Edge/Application/msedge.exe')).find((f) => f && fs.existsSync(f));
  const [cmd, args] = process.platform !== 'win32' ? ['xdg-open', [url]] : edge ? [edge, ['--app=' + url]] : ['explorer.exe', [url]];
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

async function main() {
  const key = process.env.LUPUS_KEY || crypto.randomBytes(16).toString('hex');
  const settings = (page) => () => spawn('explorer.exe', ['ms-settings:' + page], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  const server = createServer({ read: reader(), key, commands: { hotspot: settings('network-mobilehotspot'), bluetooth: settings('bluetooth'), wifi: settings('network-wifi') } });
  const port = await listen(server, Number(process.env.LUPUS_PORT) || 8321);
  const url = `http://127.0.0.1:${port}/?host=${key}`;
  console.log(`\n  LUPUS\n\n  IT  Il gioco e' aperto. Tieni aperta questa finestra: se la chiudi la partita si ferma.\n  EN  The game is open. Keep this window open: closing it stops the game.\n\n  ${url}\n`);
  if (!process.env.LUPUS_NO_OPEN) openWindow(url);
}

module.exports = { createServer, listen, addresses };
if (!process.env.LUPUS_TEST) main().catch((e) => { console.error(e); process.exitCode = 1; });

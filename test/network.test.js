import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Room } from '../web/js/room.js';
import { seeded } from './helper.js';

process.env.LUPUS_TEST = '1';
const { createServer, listen } = createRequire(import.meta.url)('../server/main.cjs');
const WEB = path.resolve(import.meta.dirname, '../web');
const read = (n) => { const f = path.join(WEB, n); return f.startsWith(WEB) && fs.existsSync(f) && fs.statSync(f).isFile() ? fs.readFileSync(f) : null; };
const until = async (fn, what, ms = 4000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('timeout: ' + what); await new Promise((r) => setTimeout(r, 5)); } };

const stops = [];
after(() => stops.forEach((stop) => stop())); // also when a test fails: an open server would keep the run going
async function setup() {
  const server = createServer({ read, key: 'SECRET' });
  const port = await listen(server, 18400 + Math.floor(Math.random() * 1000));
  const base = `127.0.0.1:${port}`, open = [];
  const dial = (p, origin = 'http://' + base) => { const w = new WebSocket(`ws://${base}${p}`, { headers: { origin } }); open.push(w); w.log = []; w.addEventListener('message', (e) => w.log.push(JSON.parse(e.data))); w.addEventListener('error', () => { w.failed = true; }); return w; };
  const stop = () => { open.forEach((w) => w.close()); server.closeAllConnections(); server.close(); };
  stops.push(stop);
  return { base, dial, stop };
}
async function den(s, clock) {
  const host = s.dial('/host?key=SECRET');
  await until(() => host.log.some((m) => m.t === 'info'), 'info');
  const room = new Room({ name: 'Host', send: (c, d) => host.send(JSON.stringify({ c, d })), now: () => clock.t, rng: seeded(7) });
  host.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.t === 'msg') room.receive(m.c, m.d); if (m.t === 'close') room.closed(m.c); });
  const guest = async (name, key = name.padEnd(20, '_'), code = room.code) => {
    const w = s.dial('/ws');
    await until(() => w.readyState === 1, 'open');
    w.send(JSON.stringify({ t: 'join', code, name, key }));
    await until(() => w.log.length, 'answer');
    Object.defineProperty(w, 'v', { get: () => w.log.filter((m) => m.t === 'view').at(-1)?.v });
    w.act = (m) => w.send(JSON.stringify({ t: 'act', m }));
    return w;
  };
  return { room, guest };
}

test('only the host page may lead, other sites and odd paths are refused', async () => {
  const s = await setup();
  const bad = [s.dial('/host?key=nope'), s.dial('/ws', 'http://evil.example'), s.dial('/other')];
  await until(() => bad.every((w) => w.failed || w.readyState === 3), 'refusals');
  const get = (p) => new Promise((r) => http.get({ host: '127.0.0.1', port: s.base.split(':')[1], path: p }, (res) => { res.resume(); r(res.statusCode); }));
  assert.equal(await get('/'), 200);
  assert.equal(await get('/js/app.js'), 200);
  assert.equal(await get('/%2e%2e/package.json'), 404);
  assert.equal(await get('/..%5cpackage.json'), 404);
  assert.equal(await get('/%'), 404);
  assert.equal(await get('/'), 200, 'still alive after a malformed address');
  s.stop();
});

test('join rules', async () => {
  const s = await setup(), { room, guest } = await den(s, { t: 0 });
  assert.equal((await guest('Ada', undefined, 'ZZZ1')).log[0].k, 'badCode');
  const ada = await guest('  Ada \n ');
  assert.equal(ada.v.me.name, 'Ada');
  assert.equal((await guest('ada', 'another-key-123456')).log[0].k, 'nameTaken');
  assert.equal((await guest(' ', 'third-key-12345678')).log[0].k, 'noName');
  assert.ok(!JSON.stringify(ada.v).includes('key'), 'keys are never sent out');
  assert.equal(room.members.length, 2);
  s.stop();
});

test('a whole game over the network with guests, bots, a drop and a return', async () => {
  const s = await setup(), clock = { t: 0 }, { room, guest } = await den(s, clock);
  const guests = [];
  for (const n of ['Ada', 'Bea', 'Ciro', 'Dora']) guests.push(await guest(n));
  for (let i = 0; i < 4; i++) room.addBot();
  assert.equal(room.members.length, 9);
  assert.ok(room.start());
  await until(() => guests.every((w) => w.v.me?.role), 'roles');
  guests.forEach((w) => w.act({ a: 'ack' }));
  room.hostAct({ a: 'ack' });

  await until(() => room.game.s.acks.length >= 5, 'acks');
  guests[0].close();
  await until(() => !room.game.p(room.members[1].id).on, 'drop');
  assert.equal((await guest('Late')).log[0].k, 'started');
  guests[0] = await guest('Ada');
  assert.equal(guests[0].v.me.role, room.game.p(room.members[1].id).role, 'same seat after coming back');

  let safety = 0;
  while (room.game.s.phase !== 'end') {
    assert.ok(++safety < 5000, 'stuck in ' + room.game.s.phase);
    clock.t += 1000;
    room.tick();
    const st = room.game.s;
    if (st.card || ['dawn', 'day', 'dusk'].includes(st.phase)) room.next();
    for (const m of room.members.filter((x) => !x.bot)) {
      const v = room.game.viewFor(m.id), w = guests[room.members.indexOf(m) - 1];
      let msg = null;
      if (v.phase === 'night' && v.task?.targets && !v.pick?.t.length) msg = { a: 'pick', t: v.task.targets.slice(0, v.task.n) };
      if (v.phase === 'vote' && v.me.alive && v.vote.voters.includes(m.id) && !v.myVote) msg = { a: 'pick', t: [v.vote.candidates.find((id) => id !== m.id)] };
      if (!msg) continue;
      if (w) { w.act(msg); await until(() => { const x = room.game.viewFor(m.id); return x.phase !== v.phase || x.pick?.t.length || x.myVote; }, 'choice of ' + m.name); } else room.hostAct(msg);
    }
  }
  await until(() => guests.every((w) => w.v.phase === 'end'), 'everyone sees the end');
  assert.ok(guests[0].v.players.every((p) => p.role));
  room.again();
  await until(() => guests.every((w) => w.v.phase === 'lobby'), 'back to the lobby');
  s.stop();
});

test('a one-night game over the network, from every ready-made match to the results', async () => {
  const s = await setup(), clock = { t: 0 }, { room, guest } = await den(s, clock);
  room.setRules('one');
  assert.equal(room.start(), false, 'one player is not enough');
  const guests = [await guest('Ada'), await guest('Bea')];
  room.addBot();
  await until(() => guests[1].v.plan?.preset === 'first', 'guests see the match');
  room.choose('custom');
  room.setRole('nVillager', -1);
  assert.deepEqual(room.problems, ['nightTotal']);
  assert.equal(room.start(), false);
  room.setRole('nTanner', 1);
  assert.deepEqual(room.problems, []);
  for (const preset of ['custom', ...room.plan.presets.map((p) => p.id)]) {
    room.choose(preset);
    assert.ok(room.start(), preset);
    const game = room.game;
    room.hostAct({ a: 'ack' });
    guests.forEach((w) => w.act({ a: 'ack' }));
    await until(() => game.s.acks.length >= 3, 'acks');
    guests[0].act({ a: 'claim', role: 'nSeer' }); // too early: ignored
    for (let i = 0; game.s.phase !== 'end'; i++) {
      assert.ok(i < 400, 'stuck in ' + game.s.phase);
      const humans = room.members.filter((m) => !m.bot);
      for (const m of humans) {
        const w = guests[room.members.indexOf(m) - 1], v = game.viewFor(m.id);
        const t = v.task && !v.task.done ? v.task.targets.slice(-v.task.n) : v.phase === 'vote' && !v.myVote ? [v.players.find((p) => p.id !== m.id).id] : null;
        if (!t) continue;
        const before = JSON.stringify([game.s.acts, game.s.votes]);
        if (w) { w.act({ a: 'pick', t }); await until(() => JSON.stringify([game.s.acts, game.s.votes]) !== before, 'choice of ' + m.name); } else room.hostAct({ a: 'pick', t });
      }
      clock.t += game.s.phase === 'day' ? 20000 : 3000;
      room.tick();
    }
    await until(() => guests.every((w) => w.v.phase === 'end'), 'the end');
    assert.ok(guests[0].v.result && guests[0].v.players.every((p) => p.role) && guests[0].v.center.length === 3);
    room.again();
    await until(() => guests.every((w) => w.v.phase === 'lobby'), 'lobby');
  }
  s.stop();
});

test('a second host window takes over once, without a tug of war', async () => {
  const s = await setup(), first = s.dial('/host?key=SECRET');
  await until(() => first.log.length, 'first host');
  const second = s.dial('/host?key=SECRET');
  await until(() => first.log.some((m) => m.t === 'replaced') && first.readyState === 3, 'the first is told and closed');
  await until(() => second.log.some((m) => m.t === 'info'), 'second host');
  assert.equal(second.readyState, 1);
  s.stop();
});

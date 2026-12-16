import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { start } from '../server.js';
import { WebSocket } from '../vendor/ws/wrapper.mjs';
import { sliceWave } from '../public/recording.js';
import { pose, campaign } from '../public/levels.js';

test(
  'HTTP 3800 / WS 3801: live login, movement, co-op rescue, invitation and durable save',
  { timeout: 22000 },
  async () => {
    const dir = fs.mkdtempSync(path.resolve('test-data-'));
    const clients = [];
    const opts = { dir, host: '127.0.0.1' };
    let srv = start(opts);
    const live = () =>
      Promise.all([srv.api, srv.ui].filter((x) => !x.listening).map((s) => once(s, 'listening')));
    async function connect() {
      const s = new WebSocket('ws://127.0.0.1:3801/link', { origin: 'http://127.0.0.1:3800' });
      clients.push(s);
      const queue = [];
      s.on('message', (raw) => queue.push(JSON.parse(raw.toString())));
      const next = async (type, when = () => true, limit = 5000) => {
        const until = Date.now() + limit;
        while (Date.now() < until) {
          while (queue.length) {
            const m = queue.shift();
            if (m.type === type && when(m)) return m;
          }
          await new Promise((done) => setTimeout(done, 12));
        }
        throw Error('timed out on ' + type);
      };
      await once(s, 'open');
      return { s, next, send: (m) => s.send(JSON.stringify(m)) };
    }
    try {
      await live();
      const base = 'http://127.0.0.1:3800';
      for (const file of [
        '/',
        '/assets/three.js',
        '/style.css',
        '/sound/cistern.mp3',
        '/assets/matter.png',
        '/assets/night.png',
        '/assets/realm.png',
        '/assets/faces.png',
        '/ambush.js',
        '/wedding.js',
        '/assets/wedding.png',
        '/sound/suona.mp3',
        '/scenery.js',
        '/channel.js',
        '/spirits.js',
        '/atmosphere.js',
        '/characters.js',
        '/doubao.js',
        '/doubao.css',
        '/greeting.js',
        '/recording.js',
        '/sound/doubao-female.mp3',
        '/sound/mouse.mp3',
        '/sound/baby.mp3',
        '/exit.js',
        '/jump.js',
        '/motion.js',
        '/hunter.js',
        '/looks.js',
        '/portrait.js',
        '/social.css',
        '/client.js',
        '/render.js',
        '/health',
      ]) {
        const res = await fetch(base + file);
        assert(res.ok, file);
        assert((await res.arrayBuffer()).byteLength > 8);
      }
      const hidden = await fetch(base + '/data/players.json');
      assert.equal(hidden.status, 404);
      const a = await connect(),
        b = await connect();
      const cred = { type: 'auth', mode: 'register', name: '潮汐甲', password: 'example-test-42' };
      a.send({ ...cred, avatar: 'diver', color: 3 });
      const { seed } = await a.next('ready');
      assert(Number.isInteger(seed));
      assert.deepEqual(
        srv.game.pools.map((p) => p.l.id),
        campaign(seed).map((l) => l.id),
      );
      const first = await a.next('frame');
      const id = first.id;
      assert.equal(first.roster[0].avatar, 'diver');
      assert.equal(first.roster[0].color, 3);
      b.send(cred);
      assert.match((await b.next('error')).message, /注册/);
      b.send({ ...cred, mode: 'login', password: 'wrong-pass' });
      assert.match((await b.next('error')).message, /密码/);
      b.send({ ...cred, name: '潮汐乙' });
      assert.equal((await b.next('ready')).seed, seed);
      const id2 = (await b.next('frame')).id;
      const paired = await a.next('frame', (m) => m.roster.length === 2);
      assert.equal(paired.roster.find((x) => x.id === id2).avatar, 'peach');
      assert.equal(paired.critters.length, 9);
      const shared = await b.next('frame', (m) => m.critters.length === 9);
      assert.deepEqual(paired.critters, shared.critters);
      const pathVoice = base + '/doubao-voice';
      const initialClip = await fetch(pathVoice);
      assert.equal(initialClip.headers.get('x-voice-source'), 'builtin');
      assert.equal(initialClip.headers.get('content-type'), 'audio/mpeg');
      assert.deepEqual(
        Buffer.from(await initialClip.arrayBuffer()),
        fs.readFileSync(new URL('../public/sound/doubao-female.mp3', import.meta.url)),
      );
      const audioFixture = new Float32Array(44100);
      audioFixture.fill(0.1, 100, 200);
      const part = sliceWave(
        {
          getChannelData: () => audioFixture,
          numberOfChannels: 1,
          length: 44100,
          sampleRate: 44100,
        },
        0,
        0.8,
      );
      const post = (body, origin = base) =>
        fetch(pathVoice, {
          method: 'POST',
          body,
          headers: { origin, 'Content-Type': 'audio/wav' },
        });
      assert.equal((await post(part, 'https://example.org')).status, 403);
      assert.equal((await post(new Uint8Array(260))).status, 422);
      assert.equal((await post(part)).status, 201);
      await Promise.all([a.next('voiceChanged'), b.next('voiceChanged')]);
      const updated = await fetch(pathVoice);
      assert.equal(updated.headers.get('x-voice-source'), 'import');
      assert.equal(updated.headers.get('content-type'), 'audio/wav');
      assert.deepEqual(await updated.arrayBuffer(), part);
      a.send({ type: 'appearance', avatar: 'peach', color: 4 });
      const update = await a.next('appearance');
      assert.equal(update.color, 4);
      await b.next('frame', (m) =>
        m.roster.some((x) => x.id === id && x.avatar === 'peach' && x.color === 4),
      );
      const txt = '这里有小老鼠 🐭 一起过关吧！';
      b.send({ type: 'chat', text: txt });
      const chat = await a.next('chat');
      assert.equal(chat.id, id2);
      assert.equal(chat.text, txt);
      assert.equal(chat.name, '潮汐乙');
      assert.deepEqual(await b.next('chat'), chat);
      await a.next('frame', (m) => m.roster.some((x) => x.id === id2 && x.wave > 0));
      const p = srv.game.players.get(id),
        q = srv.game.players.get(id2);
      const area = srv.game.pools[0];
      await a.next('frame', (m) => m.t > p.freeze);
      const heartbeat = setInterval(() => a.send({ type: 'input', x: 0, z: 0.75, yaw: 0 }), 80);
      a.send({ type: 'input', x: 0, z: 0.75, jump: true });
      try {
        await a.next('frame', (m) => m.roster.find((v) => v.id === id).floor === 0, 3000);
      } finally {
        clearInterval(heartbeat);
      }
      a.send({ type: 'input', x: 0, z: 0 });
      const anchor = pose(area.l.boards[0], srv.game.t);
      srv.game.reset(p, 1, { ...anchor, id: 0 });
      Object.assign(q, { floor: null, wet: true, y: -1.05, z: 4.6, down: srv.game.t });
      b.send({ type: 'help' });
      const call = await a.next('sos');
      assert.equal(call.name, q.name);
      await b.next('frame', (m) => m.roster.find((v) => v.id === id2).progress > 2.5);
      await b.next('frame', (m) => m.roster.find((v) => v.id === id2).floor === 0);
      assert(!q.down);
      srv.game.reset(p, 6);
      a.send({ type: 'chat', text: '第六关见 👋' });
      const cross = await b.next('chat');
      assert.equal(cross.n, 6);
      assert.equal(q.n, 1);
      assert.equal(cross.text, '第六关见 👋');
      a.send({ type: 'invite', id: id2 });
      await b.next('frame', (m) => m.invite?.id === id);
      b.send({ type: 'answer', yes: false });
      await a.next('note', (m) => m.text.includes('拒绝'));
      assert.equal(p.uses, 3);
      a.send({ type: 'invite', id: id2 });
      await b.next('frame', (m) => m.invite?.id === id);
      b.send({ type: 'answer', yes: true });
      await a.next('frame', (m) => m.uses === 2 && m.roster.every((v) => v.n === 6));
      assert(!fs.readFileSync(path.join(dir, 'players.json'), 'utf8').includes(cred.password));
      for (const s of clients) s.terminate();
      srv.close();
      srv = start(opts);
      await live();
      assert.deepEqual(await (await fetch(pathVoice)).arrayBuffer(), part);
      const reconnect = await connect();
      reconnect.send({ ...cred, mode: 'login' });
      assert.equal((await reconnect.next('ready')).seed, seed);
      const f = await reconnect.next('frame');
      assert.equal(f.roster[0].n, 6);
      assert.equal(f.uses, 2);
      assert.equal(f.roster[0].avatar, 'peach');
      assert.equal(f.roster[0].color, 4);
      assert(!fs.readFileSync(path.join(dir, 'players.json'), 'utf8').includes(txt));
      assert.equal(f.roster[0].floor, -1);
      // Simulate copying a v1.5.1 save with the original final stage into the new game.
      reconnect.s.terminate();
      srv.close();
      const file = path.join(dir, 'players.json');
      const users = JSON.parse(fs.readFileSync(file, 'utf8'));
      const user = users.find(([, u]) => u.name === cred.name)[1];
      user.level = 10;
      delete user.stageId;
      fs.writeFileSync(file, JSON.stringify(users));
      srv = start(opts);
      await live();
      const old = await connect();
      old.send({ ...cred, mode: 'login' });
      await old.next('ready');
      const migrated = await old.next('frame');
      assert.equal(migrated.roster[0].n, 16);
      assert.equal(migrated.uses, 2);
      assert.equal(migrated.roster[0].color, 4);
    } finally {
      for (const s of clients) s.terminate();
      srv.close();
      fs.rmSync(dir, { force: true, recursive: true });
    }
  },
);

test(
  'local bamboo trial accepts guests at the shuffled bamboo stage and creates no account',
  { timeout: 8000 },
  async () => {
    const dir = fs.mkdtempSync(path.resolve('test-data-'));
    const srv = start({ front: 0, back: 0, dir, host: '127.0.0.1', bamboo: true });
    let socket;
    try {
      if (!srv.ui.listening) await once(srv.ui, 'listening');
      const host = '127.0.0.1:' + srv.ui.address().port;
      assert((await (await fetch('http://' + host + '/health')).json()).bamboo);
      socket = new WebSocket('ws://' + host + '/link');
      await once(socket, 'open');
      socket.send(
        JSON.stringify({ type: 'auth', mode: 'register', name: '测试登录', password: 'testpass' }),
      );
      const [err] = await once(socket, 'message');
      assert.match(JSON.parse(err).message, /游客/);
      const framePromise = new Promise((resolve) => {
        socket.on('message', (buffer) => {
          const data = JSON.parse(buffer);
          if (data.type === 'frame') resolve(data);
        });
      });
      socket.send(JSON.stringify({ type: 'auth', mode: 'guest' }));
      const f = await framePromise;
      assert.equal(srv.game.pools[f.roster[0].n - 1].l.id, 'bamboo');
      assert.equal(f.hunter.mode, 'deep');
      assert.equal(f.roster[0].wet, false);
      assert.equal(fs.existsSync(path.join(dir, 'players.json')), false);
    } finally {
      socket?.terminate();
      srv.close();
      fs.rmSync(dir, { force: true, recursive: true });
    }
  },
);

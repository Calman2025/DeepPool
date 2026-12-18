import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { networkInterfaces } from 'node:os';
import { execFile } from 'node:child_process';
import { WebSocketServer } from './vendor/ws/wrapper.mjs';
import { lookOf } from './public/looks.js';
import { recording } from './voice.js';
import { World } from './simulation.js';
import { STEP, campaign } from './public/levels.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(root, 'public');
const mime = {
  '.js': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};
const compressible = new Set(['.js', '.html', '.css', '.svg']);
const longCache = new Set(['.jpg', '.jpeg', '.webp', '.png', '.woff2', '.mp3', '.ogg', '.wav']);
const gzipCache = new Map();
const derive = promisify(scrypt);
function staticFiles(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');
    const file = path.resolve(
      web,
      '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)),
    );
    const ext = path.extname(file);
    if (!file.startsWith(web + path.sep) || !mime[ext]) throw Error();
    const stat = fs.statSync(file);
    if (!stat.isFile()) throw Error();
    const etag = '"' + stat.size.toString(16) + '-' + Math.trunc(stat.mtimeMs).toString(16) + '"';
    const cacheControl = longCache.has(ext) ? 'public, max-age=86400' : 'no-cache';
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, {
        ETag: etag,
        'Cache-Control': cacheControl,
      });
      res.end();
      return;
    }
    const headers = {
      'Content-Type': mime[ext],
      'Cache-Control': cacheControl,
      ETag: etag,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    };
    const acceptsGzip =
      compressible.has(ext) &&
      stat.size > 1024 &&
      /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
    if (acceptsGzip) {
      let entry = gzipCache.get(file);
      if (!entry || entry.etag !== etag) {
        entry = { etag, body: gzipSync(fs.readFileSync(file), { level: 6 }) };
        gzipCache.set(file, entry);
      }
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = entry.body.length;
      headers.Vary = 'Accept-Encoding';
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : entry.body);
      return;
    }
    headers['Content-Length'] = stat.size;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res);
  } catch {
    res.writeHead(404);
    res.end();
  }
}
export function start({
  front = 3800,
  back = 3801,
  dir = path.join(root, 'data'),
  host = '0.0.0.0',
  preview = false,
  bamboo = false,
} = {}) {
  const database = path.join(dir, 'players.json');
  fs.mkdirSync(dir, { recursive: true });
  const users = new Map(
    fs.existsSync(database) ? JSON.parse(fs.readFileSync(database, 'utf8')) : [],
  );
  const routeFile = path.join(dir, 'route.json');
  const seed = fs.existsSync(routeFile)
    ? JSON.parse(fs.readFileSync(routeFile, 'utf8')).seed
    : randomBytes(4).readUInt32LE();
  if (!fs.existsSync(routeFile)) fs.writeFileSync(routeFile, JSON.stringify({ seed }));
  const levels = campaign(seed);
  const guestLevel = bamboo ? levels.find((l) => l.id === 'bamboo').n : 1;
  // Version 1.5 saved just an index. Resolve it against the original ten scenes.
  for (const user of users.values()) {
    const stage = levels.find((l) =>
      user.stageId ? l.id === user.stageId : l.original === user.level,
    );
    user.level = stage?.n ?? 1;
    user.stageId = levels[user.level - 1].id;
  }
  function write() {
    fs.writeFileSync(database + '.tmp', JSON.stringify([...users]), { mode: 0o600 });
    fs.renameSync(database + '.tmp', database);
  }
  function save(p) {
    if (
      p.user.guest ||
      (p.user.level === p.n &&
        p.user.uses === p.uses &&
        p.user.avatar === p.avatar &&
        p.user.color === p.color)
    )
      return;
    p.user.level = p.n;
    p.user.stageId = levels[p.n - 1].id;
    p.user.uses = p.uses;
    Object.assign(p.user, lookOf(p));
    write();
  }
  function transmit(socket, obj) {
    if (socket.readyState === 1 && socket.bufferedAmount < 128000) socket.send(JSON.stringify(obj));
  }
  const game = new World(save, (p, m) => transmit(p.socket, m), levels);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
  const active = new Set(),
    attempts = new Map();
  let guest = 0;
  wss.on('connection', (socket, req) => {
    let p = null,
      busy = false,
      packets = 0,
      epoch = Date.now();
    socket.alive = true;
    const ip = req.socket.remoteAddress;
    const fail = (message) => transmit(socket, { type: 'error', message });
    socket.on('error', () => socket.terminate());
    socket.on('pong', () => (socket.alive = true));
    socket.on('close', () => {
      if (p) {
        active.delete(p.user);
        game.remove(p);
      }
    });
    socket.on('message', async (data) => {
      const now = Date.now();
      if (now - epoch > 1000) {
        packets = 0;
        epoch = now;
      }
      if (++packets > 190) return socket.close(1008);
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (p) {
        try {
          game.command(p, msg);
        } catch (err) {
          console.error('操作失败', err.message);
          fail('操作失败，请检查存档目录。');
        }
        return;
      }
      if (busy || msg.type !== 'auth') return;
      busy = true;
      try {
        const { mode, password } = msg;
        let user;
        if (bamboo && mode !== 'guest') return fail('竹林试玩仅开放游客体验。');
        if (mode === 'guest') {
          user = {
            name: '潜客·' + String(++guest).padStart(3, '0'),
            guest: true,
            level: guestLevel,
          };
        } else {
          const name = typeof msg.name === 'string' ? msg.name.trim().normalize('NFKC') : '';
          if (!/^[\p{L}\p{N}_-]{2,12}$/u.test(name))
            return fail('昵称需为 2–12 个字，可含数字、下划线或短横线。');
          if (typeof password !== 'string' || password.length < 6 || password.length > 72)
            return fail('密码长度需为 6–72 位。');
          const log = (attempts.get(ip) || []).filter((t) => now - t < 60000);
          if (log.length >= 35) return fail('操作频繁，请稍后重试。');
          log.push(now);
          attempts.set(ip, log);
          const key = name.toLowerCase();
          user = users.get(key);
          if (mode === 'register') {
            if (user) return fail('该昵称已被注册，请直接登录或更换昵称。');
            const salt = randomBytes(16).toString('hex');
            const hash = (await derive(password, salt, 64)).toString('hex');
            if (users.has(key)) return fail('该昵称已被使用。');
            user = { name, salt, hash, level: 1, stageId: levels[0].id, uses: 3, ...lookOf(msg) };
            users.set(key, user);
            write();
          } else if (mode === 'login') {
            if (
              !user ||
              !timingSafeEqual(await derive(password, user.salt, 64), Buffer.from(user.hash, 'hex'))
            )
              return fail('昵称或密码有误。');
          } else return fail('请选择登录方式。');
        }
        if (active.has(user)) return fail('该账号正在游戏中。');
        if (socket.readyState !== 1) return;
        active.add(user);
        p = game.add(user);
        p.socket = socket;
        transmit(socket, { type: 'ready', seed, guest: !!user.guest });
        transmit(socket, game.snapshot(p));
      } catch (err) {
        console.error(err.message);
        fail('读写存档失败，请确认部署目录可写。');
      } finally {
        busy = false;
      }
    });
  });
  function health(req, res) {
    if (req.url !== '/health') {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ online: game.players.size, bamboo }));
  }
  function upgrade(req, socket, head) {
    if (req.url !== '/link') return socket.destroy();
    try {
      if (
        !preview &&
        req.headers.origin &&
        new URL(req.headers.origin).hostname !== new URL('http://' + req.headers.host).hostname
      )
        return socket.destroy();
    } catch {
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  }
  const clip = recording(dir, web, () => {
    for (const p of game.players.values()) transmit(p.socket, { type: 'voiceChanged' });
  });
  const api = http.createServer(health),
    ui = http.createServer((req, res) =>
      req.url === '/doubao-voice'
        ? clip(req, res)
        : req.url === '/health'
          ? health(req, res)
          : staticFiles(req, res),
    );
  api.on('upgrade', upgrade);
  ui.on('upgrade', upgrade);
  api.listen(back, host);
  ui.listen(front, host);
  let last = performance.now(),
    acc = 0,
    index = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (acc >= STEP) {
      acc -= STEP;
      game.tick();
      if (++index % 3 === 0)
        for (const p of game.players.values()) transmit(p.socket, game.snapshot(p));
    }
  }, 8);
  const beat = setInterval(() => {
    for (const s of wss.clients) {
      if (!s.alive) s.terminate();
      else {
        s.alive = false;
        s.ping();
      }
    }
    for (const [ip, a] of attempts) if (Date.now() - a.at(-1) > 60000) attempts.delete(ip);
  }, 15000);
  return {
    game,
    api,
    ui,
    close() {
      clearInterval(timer);
      clearInterval(beat);
      for (const s of wss.clients) s.terminate();
      wss.close();
      api.close();
      ui.close();
    },
  };
}
// Use Node's entry-point check when available, even for a Windows path alias.
if (
  import.meta.main ??
  (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
) {
  const preview = process.argv.includes('--preview');
  // A local guest session for trying the encounter without using a campaign save.
  const bamboo = process.argv.includes('--bamboo');
  const front = bamboo ? 3810 : preview ? Number(process.env.PORT || 3800) : 3800;
  const back = bamboo ? 3811 : 3801;
  const address = 'http://' + (bamboo ? '127.0.0.1' : 'localhost') + ':' + front;
  const server = bamboo
    ? start({ front, back, bamboo, host: '127.0.0.1', dir: path.join(root, 'data-bamboo') })
    : start({ front, preview });
  for (const s of [server.api, server.ui])
    s.on('error', (e) => {
      console.error(
        e.code === 'EADDRINUSE' ? '端口 ' + e.port + ' 已占用，请先关闭冲突程序。' : e.message,
      );
      process.exit(1);
    });
  server.ui.on('listening', () => {
    console.log(
      '\n   DEEP POOL  /  深池 1.8.0' +
        (bamboo ? ' · 竹林试玩' : '') +
        '\n   前端   ' +
        address +
        '\n   后端   ' +
        back,
    );
    // Listing LAN addresses is optional. Some machines allow listening but
    // restrict network adapter enumeration.
    let interfaces = {};
    try {
      if (!bamboo) interfaces = networkInterfaces();
    } catch {
      console.warn('   无法读取局域网地址，本机仍可正常游戏。');
    }
    for (const list of Object.values(interfaces))
      for (const item of list || [])
        if (item.family === 'IPv4' && !item.internal)
          console.log('   局域网 http://' + item.address + ':' + front);
    console.log('\n   请保持本窗口开启。按 Ctrl+C 关闭游戏服务。\n');
    if (process.platform === 'win32' && process.argv.includes('--open'))
      execFile('rundll32.exe', ['url.dll,FileProtocolHandler', address + '/'], () => {});
  });
  process.on('SIGINT', () => {
    server.close();
    process.exit(0);
  });
}

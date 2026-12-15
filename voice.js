import fs from 'node:fs';
import path from 'node:path';

const MAX = 44 + 48000 * 2 * 10;
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
function fromHost(req) {
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return false;
  try {
    const origin = new URL(req.headers.origin);
    return (
      origin.protocol === 'http:' && localHosts.has(origin.hostname) && origin.host === req.headers.host
    );
  } catch {
    return false;
  }
}
// Accept only the short, uncompressed, mono clip produced by the in-game editor.
export function validWave(b) {
  if (b.length < 44 || b.length > MAX) return false;
  const rate = b.readUInt32LE(24),
    bytes = b.length - 44;
  return (
    b.toString('ascii', 0, 4) === 'RIFF' &&
    b.readUInt32LE(4) === b.length - 8 &&
    b.toString('ascii', 8, 16) === 'WAVEfmt ' &&
    b.readUInt32LE(16) === 16 &&
    b.readUInt16LE(20) === 1 &&
    b.readUInt16LE(22) === 1 &&
    [44100, 48000].includes(rate) &&
    b.readUInt32LE(28) === 2 * rate &&
    b.readUInt16LE(32) === 2 &&
    b.readUInt16LE(34) === 16 &&
    b.toString('ascii', 36, 40) === 'data' &&
    b.readUInt32LE(40) === bytes &&
    !(bytes % 2) &&
    bytes >= rate * 0.8 &&
    bytes <= rate * 20
  );
}
export function recording(dir, web, onChange) {
  const file = path.join(dir, 'doubao.wav');
  // A ready-to-play clip can also be added directly to the local game folder.
  const bundled = path.join(web, 'sound', 'doubao-female.mp3');
  const options = [
    file,
    path.join(web, 'sound', 'doubao.mp3'),
    path.join(web, 'sound', 'doubao.wav'),
    bundled,
  ];
  return async (req, res) => {
    const end = (status) => {
      res.writeHead(status);
      res.end();
    };
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (req.method === 'GET' || req.method === 'HEAD') {
        const selected = options.find((p) => fs.existsSync(p));
        if (!selected) return end(204);
        res.setHeader('X-Voice-Source', selected === bundled ? 'builtin' : 'import');
        const data = fs.readFileSync(selected);
        res.writeHead(200, {
          'Content-Type': selected.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg',
          'Content-Length': data.length,
        });
        return res.end(req.method === 'HEAD' ? undefined : data);
      }
      if (req.method !== 'POST') return end(405);
      if (!fromHost(req)) return end(403);
      if (req.headers['content-type'] !== 'audio/wav') return end(415);
      const size = Number(req.headers['content-length']);
      if (!Number.isSafeInteger(size) || size > MAX || size < 44) return end(413);
      const chunks = [];
      let actual = 0;
      for await (const chunk of req) {
        actual += chunk.length;
        if (actual > MAX) return end(413);
        chunks.push(chunk);
      }
      const clip = Buffer.concat(chunks);
      if (!validWave(clip)) return end(422);
      fs.writeFileSync(file + '.tmp', clip, { mode: 0o600 });
      fs.renameSync(file + '.tmp', file);
      onChange();
      return end(201);
    } catch {
      if (!res.headersSent) end(500);
      else res.end();
    }
  };
}

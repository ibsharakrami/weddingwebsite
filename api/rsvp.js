// Stores guest replies (RSVPs) in Upstash Redis and lets the admin read them.
// Needs the Upstash Redis integration connected to this Vercel project
// (it sets KV_REST_API_URL / KV_REST_API_TOKEN automatically).
const crypto = require('crypto');

const PIN_HASH = 'b6316aa9a0bfcfd8f2f36eae197c78173d893fb9409d12d0f1815a1fe62c89da';
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

const str = (v, n) => String(v ?? '').trim().slice(0, n);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!URL_ || !TOKEN) return res.status(503).json({ error: 'Reply storage is not connected yet' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};

  try {
    // Admin: list every reply
    if (b.action === 'list') {
      const h = crypto.createHash('sha256').update(str(b.pin, 64)).digest('hex');
      if (h !== PIN_HASH) return res.status(401).json({ error: 'Wrong PIN' });
      const flat = (await redis(['HGETALL', 'rsvps'])) || [];
      const replies = [];
      for (let i = 0; i < flat.length; i += 2) {
        try { replies.push({ id: flat[i], ...JSON.parse(flat[i + 1]) }); } catch {}
      }
      replies.sort((a, z) => (z.t || 0) - (a.t || 0));
      return res.status(200).json({ replies });
    }

    // Admin: delete one reply
    if (b.action === 'delete') {
      const h = crypto.createHash('sha256').update(str(b.pin, 64)).digest('hex');
      if (h !== PIN_HASH) return res.status(401).json({ error: 'Wrong PIN' });
      await redis(['HDEL', 'rsvps', str(b.id, 200)]);
      return res.status(200).json({ ok: true });
    }

    // Guest: save or update a reply
    const name = str(b.name, 100);
    const a = b.a === 'yes' ? 'yes' : b.a === 'no' ? 'no' : '';
    const id = str(b.id, 200) || 'n-' + name.toLowerCase();
    if (!name || !a) return res.status(400).json({ error: 'Name and attendance are required' });
    const count = await redis(['HLEN', 'rsvps']);
    if (count > 3000) return res.status(429).json({ error: 'Too many replies' });
    const rec = { name, a, m: str(b.m, 1000), path: str(b.path, 200), lang: b.lang === 'ur' ? 'ur' : 'en', t: Date.now() };
    await redis(['HSET', 'rsvps', id, JSON.stringify(rec)]);
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: 'Could not reach reply storage' });
  }
};

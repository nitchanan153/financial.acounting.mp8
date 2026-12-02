// Reads a bank transfer slip with Claude for the website build (Vercel function).
// GET  -> { enabled } : whether slip reading is set up (ANTHROPIC_API_KEY in Vercel's environment variables)
// POST { prompt, image: { mediaType, data(base64) } } -> { json } : what Claude read from the slip
// Only people who can edit the app may use it: the caller sends their Firebase ID token, which is verified here,
// and their access/{email} document is read with that same token (so firestore.rules decide).
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { projectId } from './_config.js';

const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
const MEDIA = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';

async function caller(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token || !projectId) return null;
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: `https://securetoken.google.com/${projectId}`, audience: projectId });
    if (!payload.email || payload.email_verified !== true) return null;
    const email = String(payload.email).toLowerCase();
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/access/${encodeURIComponent(email)}`, { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) return null;
    const role = (await r.json())?.fields?.role?.stringValue || '';
    return { email, role };
  } catch (e) { return null; }
}

function firstJson(text) {
  const s = String(text || '').replace(/```(?:json)?/gi, ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.ANTHROPIC_API_KEY;
  if (req.method === 'GET') return res.status(200).json({ enabled: !!key && !!projectId });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method', code: 'invalid_argument' });
  if (!key) return res.status(501).json({ error: 'ANTHROPIC_API_KEY is not set', code: 'images_unavailable' });
  const who = await caller(req);
  if (!who) return res.status(401).json({ error: 'sign in again', code: 'not_granted' });
  if (!['owner', 'editor'].includes(who.role)) return res.status(403).json({ error: 'view only', code: 'not_granted' });

  const { prompt, image } = req.body || {};
  if (typeof prompt !== 'string' || !prompt || prompt.length > 6000 || !image || !MEDIA.includes(image.mediaType) || typeof image.data !== 'string' || image.data.length > 4000000)
    return res.status(400).json({ error: 'bad request', code: 'image_rejected' });

  let r;
  try {
    r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 1024, messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } },
        { type: 'text', text: prompt },
      ] }] }),
    });
  } catch (e) { return res.status(502).json({ error: 'Claude API unreachable', code: 'unavailable' }); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = r.status === 429 || r.status === 529 ? 'rate_limited' : r.status === 400 ? 'image_rejected' : 'unavailable';
    return res.status(r.status === 429 || r.status === 529 ? 429 : 502).json({ error: out?.error?.message || 'Claude API error', code });
  }
  const text = (out.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  const json = firstJson(text);
  if (!json) return res.status(502).json({ error: 'no JSON in the answer', code: 'unavailable' });
  return res.status(200).json({ json });
}

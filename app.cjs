'use strict';
/*  Try the Look. — shop logic shared by server.js (local files) and netlify/functions/api.mjs (Netlify Blobs).
 *  Storage and page HTML are injected with init().
 */
const crypto = require('crypto');

const PORT = +process.env.PORT || 3000;
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const HTTPS_SITE = PUBLIC_URL.startsWith('https://');

/* ---------- integrations (all optional) ---------- */
const WA = {
  token: process.env.WA_TOKEN || '', phoneId: process.env.WA_PHONE_ID || '',
  owner: String(process.env.WA_OWNER || '').replace(/\D/g, ''),       // the number that answers customers
  verify: process.env.WA_VERIFY_TOKEN || '', secret: process.env.WA_APP_SECRET || '',
  base: (process.env.WA_API_BASE || 'https://graph.facebook.com/v21.0').replace(/\/+$/, ''),
};
const waReady = () => !!(WA.token && WA.phoneId && WA.owner);
const GOOGLE = {
  id: process.env.GOOGLE_CLIENT_ID || '', secret: process.env.GOOGLE_CLIENT_SECRET || '',
  authUrl: process.env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl: process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
};
const APPLE = {
  clientId: process.env.APPLE_CLIENT_ID || '', teamId: process.env.APPLE_TEAM_ID || '', keyId: process.env.APPLE_KEY_ID || '',
  key: (process.env.APPLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  authUrl: process.env.APPLE_AUTH_URL || 'https://appleid.apple.com/auth/authorize',
  tokenUrl: process.env.APPLE_TOKEN_URL || 'https://appleid.apple.com/auth/token',
};
const ANTHROPIC = { key: process.env.ANTHROPIC_API_KEY || '', url: process.env.ANTHROPIC_API_URL || 'https://api.anthropic.com/v1/messages', model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5' };
const aiReady = () => !!ANTHROPIC.key;
const googleReady = () => !!(GOOGLE.id && GOOGLE.secret);
const appleReady = () => !!(APPLE.clientId && APPLE.teamId && APPLE.keyId && APPLE.key);

/* ---------- admin password + session secret ---------- */
let PASSWORD = process.env.ADMIN_PASSWORD, generated = false;
if (PASSWORD && PASSWORD.length < 8) { console.error('ADMIN_PASSWORD must be at least 8 characters.'); process.exit(1); }
if (!PASSWORD) { PASSWORD = crypto.randomBytes(9).toString('base64url'); generated = true; }
const sha = s => crypto.createHash('sha256').update(String(s)).digest();
let SECRET = process.env.SESSION_SECRET || '';   // otherwise loaded or created in loadAll()
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const SESSION_MS = 12 * 3600e3, USER_MS = 30 * 86400e3;
const makeToken = () => { const b = (Date.now() + SESSION_MS) + '.' + crypto.randomBytes(8).toString('base64url'); return b + '.' + sign(b); };
const getCookie = (req, n) => { const c = (req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith(n + '=')); return c ? c.slice(n.length + 1) : ''; };
function authed(req) {
  const t = getCookie(req, 'rw_admin'), i = t.lastIndexOf('.'); if (i < 0) return false;
  const b = t.slice(0, i);
  return safeEq(sign(b), t.slice(i + 1)) && Number(b.split('.')[0]) > Date.now();
}
const cookie = (name, val, { maxAge, sameSite = 'Strict', secure } = {}) =>
  `${name}=${val}; HttpOnly; SameSite=${sameSite}; Path=/; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;

/* ---------- catalogue defaults (must match the page) ---------- */
const A = 'https://reel-ref-try-the-look.vercel.app/assets/';
const SHOES = ['40', '41', '42', '43', '44', '45', '46'], APPAREL = ['S', 'L', 'M', 'XL'];
const mk = (name, price, vendor, img, description, sizes, isNew) => ({
  name, price, vendor, image: A + img + '.webp', description, sizes, hidden: false, soldOut: false,
  categories: { men: true, women: true, kids: false }, isNew: !!isNew, gift: false, salePrice: null,
});
const BASE = {
  'tatum-5-orbit-copy': mk('Shoes 01', 149, 'FIXO', 'source-tatum-5-orbit-copy', 'Low-top sneaker in light grey and cream with a dark-brown swoosh and small pink accents.', SHOES),
  'tshirt': mk('Shirt 01', 199, 'FIXO', 'source-tshirt', 'Black jersey tee with a pink rib collar and a white gothic “Reign” print with a star.', APPAREL),
  'sweatshirt': mk('Shirt 02', 199, 'FIXO', 'source-sweatshirt', 'Beige crew-neck sweatshirt with a small chest print.', APPAREL),
  'tatum-5-orbit': mk('Shoes 02', 149, 'FIXO', 'source-tatum-5-orbit', 'White leather upper with a black collar, grey elephant print and red accents.', SHOES, true),
  'hoodie-black': mk('Hoodie 01', 199, 'FIXO', 'source-hoodie-black', 'Black hoodie with a grey star graphic.', APPAREL, true),
  'sweatshirt-plus': mk('Shirt 03', 199, 'FIXO', 'source-sweatshirt-plus', 'Bottle-green hoodie with cream varsity “VERDO ORIGINAL” lettering.', APPAREL),
  'hoodie': mk('Hoodie 02', 199, 'FIXO', 'source-hoodie', 'Heather-grey hoodie with a black “THANK GOD I’M AN ATHEIST” print.', APPAREL),
  'air-jordan-12-retro-copy': mk('Shoes 03', 149, 'FIXO', 'source-air-jordan-12-retro-copy', 'Black low-top leather sneaker on a white midsole.', SHOES),
};
const DEFAULT_LOOKS = [{"name": "The City Edit", "description": "A charcoal knit and easy denim.", "image": "https://reel-ref-try-the-look.vercel.app/assets/original-look-1.webp", "pieces": [{"pid": "tshirt", "x": 48, "y": 27}, {"pid": "sweatshirt", "x": 45, "y": 58}, {"pid": "tatum-5-orbit-copy", "x": 45, "y": 90}]}, {"name": "Gallery Opening", "description": "A clean white tee and relaxed denim.", "image": "https://reel-ref-try-the-look.vercel.app/assets/original-look-5.webp", "pieces": [{"pid": "hoodie-black", "x": 48, "y": 27}, {"pid": "tshirt", "x": 45, "y": 58}, {"pid": "tatum-5-orbit", "x": 45, "y": 90}]}, {"name": "Gallery Opening", "description": "Olive knitwear. A grounded palette.", "image": "https://reel-ref-try-the-look.vercel.app/assets/original-look-4.webp", "pieces": [{"pid": "sweatshirt-plus", "x": 50, "y": 27}, {"pid": "tshirt", "x": 45, "y": 58}, {"pid": "tatum-5-orbit", "x": 45, "y": 90}]}, {"name": "Studio Day", "description": "Black, white and laid-back denim.", "image": "https://reel-ref-try-the-look.vercel.app/assets/original-look-6.webp", "pieces": [{"pid": "hoodie-black", "x": 50, "y": 27}, {"pid": "tshirt", "x": 45, "y": 58}, {"pid": "tatum-5-orbit-copy", "x": 45, "y": 90}]}, {"name": "Studio Day", "description": "Burgundy layers. A tailored perspective.", "image": "https://reel-ref-try-the-look.vercel.app/assets/original-look-3.webp", "pieces": [{"pid": "sweatshirt", "x": 50, "y": 27}, {"pid": "tshirt", "x": 45, "y": 58}, {"pid": "tatum-5-orbit", "x": 45, "y": 90}]}, {"name": "Studio Day", "description": "A grey crew and your favourite denim.", "image": "https://reel-ref-try-the-look.vercel.app/assets/original-look-2.webp", "pieces": [{"pid": "hoodie", "x": 50, "y": 27}, {"pid": "tshirt", "x": 45, "y": 58}, {"pid": "air-jordan-12-retro-copy", "x": 45, "y": 90}]}];
const LOOK_NAMES = ['The City Edit', 'Gallery Opening', 'Gallery Opening', 'Studio Day', 'Studio Day', 'Studio Day'];
const LOOK_IMG = ['original-look-1', 'original-look-5', 'original-look-4', 'original-look-6', 'original-look-3', 'original-look-2'];
const defaultGallery = () => LOOK_NAMES.map((n, i) => ({ id: 'look-' + (i + 1), category: 'men', image: A + LOOK_IMG[i] + '.webp', title: n, look: i, productId: null }));
const DEFAULT_FAQS = [
  { id: 'faq-bag', q: 'How does the styling bag work?', a: 'It is a shortlist saved in this browser. Pick a size next to a piece and it is added to your bag. No payment or order is taken on this page.' },
  { id: 'faq-buy', q: 'How do I buy a piece?', a: 'Open a piece and choose Buy now. It opens that product in the shop so you can check out there.' },
  { id: 'faq-size', q: 'Which sizes are there?', a: 'Shoes come in sizes 40 to 46. Clothing comes in S, L, M and XL.' },
  { id: 'faq-help', q: 'Can I talk to a person?', a: 'Yes. Use the chat button in the corner of the page and we will reply there.' },
];

/* ---------- persistence ---------- */

const config = () => ({ google: googleReady(), apple: appleReady() });
const PRIVATE_SETTINGS = ['aiEnabled', 'aiKnowledge'];
/* Two copies of the shop data: "state" is the draft the admin edits; "state.published" is what visitors see.
   Publish copies the draft into published; Discard copies published back into the draft. */
const DRAFT_KEYS = ['products', 'stock', 'gallery', 'stores', 'faqs', 'looks', 'settings'];
const snapshotOf = s => JSON.parse(JSON.stringify(Object.fromEntries(DRAFT_KEYS.map(k => [k, s[k]]))));
const hasDraft = () => JSON.stringify(snapshotOf(state)) !== JSON.stringify(state.published);
/* every product: built-in defaults merged with the owner's edits, plus products the owner added */
function productsFrom(src) {
  const out = {};
  for (const [id, b] of Object.entries(BASE)) out[id] = Object.assign({}, b, src.products[id] || {}, { custom: false });
  for (const [id, p] of Object.entries(src.products)) if (p && p.custom && !out[id]) out[id] = Object.assign({ description: '', hidden: false, soldOut: false, categories: { men: true, women: false, kids: false }, isNew: false, gift: false, salePrice: null, vendor: 'FIXO', sizes: APPAREL, image: '' }, p, { custom: true });
  return out;
}
const allProducts = () => productsFrom(state);
const variantId = (id, k) => parseInt(crypto.createHash('sha1').update(id).digest('hex').slice(0, 8), 16) * 100 + k + 1;
/* the catalogue the page runs on (injected into the page at serve time) */
function catalogFrom(P, looksIn) {
  const items = Object.entries(P).map(([id, p]) => ({ id, name: p.name, type: '', price: p.price, image: p.image, sizes: p.sizes,
    variants: p.sizes.map((sz, k) => ({ id: variantId(id, k), a: true, o: [sz] })), url: '#shop', vendor: p.vendor, description: p.description }));
  const looks = looksIn.map(l => ({ name: l.name, description: l.description, image: l.image, products: l.pieces.map(x => x.pid), pieces: l.pieces }));
  return { source: '#shop', items, looks };
}
/* what visitors get: the published copy only (reviews are always live) */
const publicState = () => {
  const P = state.published, all = productsFrom(P);
  return { rev: state.rev, catalog: catalogFrom(all, P.looks), settings: Object.fromEntries(Object.entries(P.settings).filter(([k]) => !PRIVATE_SETTINGS.includes(k))),
    products: all, stock: P.stock, reviews: state.reviews, gallery: P.gallery, stores: P.stores, faqs: P.faqs, config: config() };
};
/* what the admin gets: the draft, plus whether it differs from what is live */
const adminState = () => ({ rev: state.rev, settings: state.settings, products: allProducts(), stock: state.stock, reviews: state.reviews,
  gallery: state.gallery, stores: state.stores, faqs: state.faqs, looks: state.looks, config: config(), draft: hasDraft() });
function save() { state.rev++; dirty.add('data.json'); }
const saveUsers = () => { dirty.add('users.json'); };
const saveChats = () => { dirty.add('chats.json'); };

/* ---------- storage (set by init) ---------- */
let STORE = null, PAGE = { index: null, admin: null };
let state, usersDb, chatsDb, byEmail;
const dirty = new Set();
function defaultsInit(DATA_IN) {
  state = Object.assign({ rev: 1, settings: {}, products: {}, stock: {}, reviews: {}, gallery: null, stores: [], faqs: null }, DATA_IN);
  state.settings = Object.assign({ aiEnabled: false, aiKnowledge: '', announcement: '', tiktok: '', instagram: '', whatsapp: '', facebook: '', youtube: '', x: '', shopTitle: '', shopSub: '', chatEnabled: true, chatWelcome: '' }, state.settings);
  if (!Array.isArray(state.gallery)) state.gallery = defaultGallery();
  if (!Array.isArray(state.faqs)) state.faqs = DEFAULT_FAQS;
  if (!Array.isArray(state.looks) || state.looks.length !== 6) state.looks = JSON.parse(JSON.stringify(DEFAULT_LOOKS));
  if (!state.published) state.published = snapshotOf(state);
  state.settings.aiEnabled = !!state.settings.aiEnabled; state.settings.aiKnowledge = String(state.settings.aiKnowledge || '');
}
function pruneChats() {
  const cut = Date.now() - CHAT_TTL; let n = 0;
  for (const [id, c] of Object.entries(chatsDb.chats)) if (c.updated < cut) { delete chatsDb.chats[id]; n++; }
  if (n) { for (const [w, id] of Object.entries(chatsDb.wa)) if (!chatsDb.chats[id]) delete chatsDb.wa[w]; dirty.add('chats.json'); }
}
let secretP = null;
function getSecret() {               // created once per process; concurrent first requests share it
  if (!secretP) secretP = (async () => {
    const sec = await STORE.read('secret.json');
    if (sec && sec.secret) return sec.secret;
    const s = crypto.randomBytes(32).toString('hex');
    await STORE.write('secret.json', { secret: s });
    const back = await STORE.read('secret.json');
    return (back && back.secret) || s;
  })();
  return secretP;
}
async function loadAll() {
  const [d, u, c] = await Promise.all([STORE.read('data.json'), STORE.read('users.json'), STORE.read('chats.json')]);
  if (!SECRET) SECRET = await getSecret();
  defaultsInit(d || {});
  usersDb = Object.assign({ users: {} }, u || {});
  chatsDb = Object.assign({ chats: {}, wa: {}, seen: [] }, c || {});
  byEmail = new Map(Object.values(usersDb.users).map(x => [x.email, x.id]));
  pruneChats();
}
async function flush() {
  const names = [...dirty]; dirty.clear();
  await Promise.all(names.map(n => STORE.write(n, n === 'data.json' ? state : n === 'users.json' ? usersDb : chatsDb)));
}

/* ---------- helpers ---------- */
const json = (res, code, obj, h = {}) => { const b = JSON.stringify(obj); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h }); res.end(b); };
const ipOf = req => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
const buckets = new Map();
function hit(key, max, ms) {
  const now = Date.now(); let b = buckets.get(key);
  if (!b || b.until < now) b = { n: 0, until: now + ms };
  b.n++; buckets.set(key, b); return b.n <= max;
}
const locked = (key, max) => { const b = buckets.get(key); return b && b.n >= max && b.until > Date.now() ? Math.ceil((b.until - Date.now()) / 60000) : 0; };
function rawBody(req, limit) {
  return new Promise((ok, no) => {
    const parts = []; let size = 0;
    req.on('data', d => { size += d.length; if (size > limit) { no(Object.assign(new Error('Too large'), { code: 413 })); req.destroy(); } else parts.push(d); });
    req.on('end', () => ok(Buffer.concat(parts)));
    req.on('error', no);
  });
}
async function body(req, limit = 20000) {
  const b = (await rawBody(req, limit)).toString('utf8');
  try { return b ? JSON.parse(b) : {}; } catch { throw Object.assign(new Error('Bad JSON'), { code: 400 }); }
}
const str = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max) : '';
const https = v => { v = str(v, 500); if (!v) return ''; try { const u = new URL(v); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };
const imgUrl = v => { if (typeof v === 'string' && /^\/media\/[\w-]{1,40}$/.test(v)) return v; return https(v); };
const bad = (res, msg) => json(res, 400, { error: msg });
const money2 = v => Number.isFinite(v) && v >= 0 && v <= 100000 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const rid = n => crypto.randomBytes(n).toString('hex');
const idOk = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);
const page = (title, msg) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font-family:Helvetica,Arial,sans-serif;max-width:480px;margin:15vh auto;padding:0 20px;line-height:1.5"><h1 style="font-weight:400">${title}</h1><p>${msg}</p><p><a href="/">Back to the shop</a></p>`;

/* ---------- customer accounts ---------- */
const scrypt = (pw, salt) => new Promise((ok, no) => crypto.scrypt(pw, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => e ? no(e) : ok(k)));
async function hashPw(pw) { const salt = crypto.randomBytes(16); return 'scrypt$' + salt.toString('base64') + '$' + (await scrypt(pw, salt)).toString('base64'); }
async function checkPw(pw, stored) {
  const [, s, h] = String(stored).split('$'); if (!s || !h) return false;
  const k = await scrypt(pw, Buffer.from(s, 'base64')); const want = Buffer.from(h, 'base64');
  return k.length === want.length && crypto.timingSafeEqual(k, want);
}
let DUMMY = null;
const userToken = u => { const exp = Date.now() + USER_MS, b = u.id + '.' + exp; return b + '.' + sign('u' + b); };
function userOf(req) {
  const t = getCookie(req, 'rw_user'), p = t.split('.'); if (p.length !== 3) return null;
  if (!safeEq(sign('u' + p[0] + '.' + p[1]), p[2]) || Number(p[1]) < Date.now()) return null;
  return usersDb.users[p[0]] || null;
}
const userCookie = (req, u) => cookie('rw_user', userToken(u), { maxAge: USER_MS / 1000, sameSite: 'Lax', secure: HTTPS_SITE || req.headers['x-forwarded-proto'] === 'https' });
const pubUser = u => u ? { name: u.name, email: u.email } : null;
const emailOk = e => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e) && e.length <= 254;
function upsertOAuth(provider, sub, email, name) {
  email = String(email || '').toLowerCase();
  let u = Object.values(usersDb.users).find(x => x.providers && x.providers[provider] === sub);
  if (!u && email && byEmail.has(email)) u = usersDb.users[byEmail.get(email)];
  if (!u) {
    if (!email) return null;
    u = { id: rid(12), email, name: str(name, 60) || email.split('@')[0], hash: '', providers: {}, created: Date.now() };
    usersDb.users[u.id] = u; byEmail.set(email, u.id);
  }
  u.providers = u.providers || {}; u.providers[provider] = sub;
  if (!u.name && name) u.name = str(name, 60);
  saveUsers(); return u;
}
const b64u = v => Buffer.from(v).toString('base64url');
const jwtPayload = t => { try { return JSON.parse(Buffer.from(String(t).split('.')[1], 'base64url').toString('utf8')); } catch { return null; } };
function appleSecret() {
  const now = Math.floor(Date.now() / 1000);
  const h = b64u(JSON.stringify({ alg: 'ES256', kid: APPLE.keyId, typ: 'JWT' }));
  const p = b64u(JSON.stringify({ iss: APPLE.teamId, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: APPLE.clientId }));
  const sig = crypto.sign('sha256', Buffer.from(h + '.' + p), { key: APPLE.key, dsaEncoding: 'ieee-p1363' });
  return h + '.' + p + '.' + sig.toString('base64url');
}
async function tokenExchange(url, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams(params), signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('token exchange failed (' + r.status + ')'); return j;
}
function oauthStart(req, res, provider) {
  const nonce = rid(16), state = nonce + '.' + sign('o' + nonce);
  const apple = provider === 'apple';
  const q = new URLSearchParams(apple
    ? { client_id: APPLE.clientId, redirect_uri: PUBLIC_URL + '/auth/apple/callback', response_type: 'code', response_mode: 'form_post', scope: 'name email', state }
    : { client_id: GOOGLE.id, redirect_uri: PUBLIC_URL + '/auth/google/callback', response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
  res.writeHead(302, {
    Location: (apple ? APPLE.authUrl : GOOGLE.authUrl) + '?' + q,
    'Set-Cookie': cookie('rw_oauth', nonce, { maxAge: 600, sameSite: apple && HTTPS_SITE ? 'None' : 'Lax', secure: apple ? HTTPS_SITE : HTTPS_SITE }),
    'Cache-Control': 'no-store',
  });
  res.end();
}
async function oauthFinish(req, res, provider, code, state, userJson) {
  const nonce = String(state || '').split('.')[0];
  if (!code || !nonce || !safeEq(sign('o' + nonce), String(state).split('.')[1] || '') || !safeEq(nonce, getCookie(req, 'rw_oauth')))
    return res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' }), res.end(page('Sign-in failed', 'That sign-in link expired or did not come from this browser. Please try again.'));
  try {
    let t, sub, email, name = '', verified;
    if (provider === 'google') {
      t = await tokenExchange(GOOGLE.tokenUrl, { code, client_id: GOOGLE.id, client_secret: GOOGLE.secret, redirect_uri: PUBLIC_URL + '/auth/google/callback', grant_type: 'authorization_code' });
      const p = jwtPayload(t.id_token); if (!p || p.aud !== GOOGLE.id || !/^(https:\/\/)?accounts\.google\.com$/.test(p.iss) || p.exp * 1000 < Date.now()) throw new Error('bad id_token');
      sub = p.sub; email = p.email; name = p.name; verified = p.email_verified === true || p.email_verified === 'true';
    } else {
      t = await tokenExchange(APPLE.tokenUrl, { code, client_id: APPLE.clientId, client_secret: appleSecret(), redirect_uri: PUBLIC_URL + '/auth/apple/callback', grant_type: 'authorization_code' });
      const p = jwtPayload(t.id_token); if (!p || p.aud !== APPLE.clientId || p.iss !== 'https://appleid.apple.com' || p.exp * 1000 < Date.now()) throw new Error('bad id_token');
      sub = p.sub; email = p.email; verified = p.email_verified === true || p.email_verified === 'true';
      try { const n = JSON.parse(userJson || '{}').name || {}; name = [n.firstName, n.lastName].filter(Boolean).join(' '); } catch {}
    }
    if (!sub || !email || !verified) throw new Error('email not verified');
    const u = upsertOAuth(provider, sub, email, name); if (!u) throw new Error('no user');
    res.writeHead(302, { Location: '/', 'Set-Cookie': [userCookie(req, u), cookie('rw_oauth', '', { maxAge: 0 })], 'Cache-Control': 'no-store' }); res.end();
  } catch (e) {
    console.error(provider + ' sign-in failed:', e.message);
    res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(page('Sign-in failed', 'We could not complete the sign-in. Please try again or use your email instead.'));
  }
}

/* ---------- support chat (+ WhatsApp relay) ---------- */
const CHAT_MAX_MSGS = 300, CHAT_MAX = 1000, CHAT_TTL = 30 * 86400e3;
const newCode = () => { for (;;) { const c = crypto.randomBytes(2).toString('hex').toUpperCase(); if (!Object.values(chatsDb.chats).some(x => x.code === c)) return c; } };
const visitorChat = req => { const id = getCookie(req, 'rw_chat'); return /^[a-f0-9]{24}$/.test(id) ? chatsDb.chats[id] || null : null; };
const pubMsg = m => ({ id: m.id, from: m.from, text: m.text, ts: m.ts });
function addMsg(chat, from, text, extra = {}) {
  const m = Object.assign({ id: rid(6), from, text, ts: Date.now() }, extra);
  chat.messages.push(m); if (chat.messages.length > CHAT_MAX_MSGS) chat.messages.splice(0, chat.messages.length - CHAT_MAX_MSGS);
  chat.updated = m.ts; if (from === 'visitor') chat.unread = (chat.unread || 0) + 1;
  saveChats();
  
  
  return m;
}
async function waSend(to, text) {
  const r = await fetch(`${WA.base}/${WA.phoneId}/messages`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + WA.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text.slice(0, 4000) } }), signal: AbortSignal.timeout(8000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || 'WhatsApp error ' + r.status), { wa: j.error });
  return j;
}
async function forwardToWhatsApp(chat, msg) {
  if (!waReady()) { msg.fwd = 'off'; saveChats(); return; }
  const first = chat.messages.filter(m => m.from === 'visitor').length === 1;
  try {
    const j = await waSend(WA.owner, `#${chat.code} · ${chat.name}\n${msg.text}` + (first ? '\n\n(Reply to this message to answer the customer)' : ''));
    msg.fwd = 'ok';
    const wid = j.messages && j.messages[0] && j.messages[0].id;
    if (wid) { chatsDb.wa[wid] = chat.id; const k = Object.keys(chatsDb.wa); if (k.length > 600) k.slice(0, 100).forEach(x => delete chatsDb.wa[x]); }
  } catch (e) { msg.fwd = 'error'; msg.fwdErr = str(e.message, 200); console.error('WhatsApp forward failed:', e.message); }
  saveChats(); 
}
async function processWhatsApp(payload) {
  for (const e of payload.entry || []) for (const c of e.changes || []) for (const m of (c.value && c.value.messages) || []) {
    if (String(m.from || '').replace(/\D/g, '') !== WA.owner) continue;
    if (chatsDb.seen.includes(m.id)) continue;
    chatsDb.seen.push(m.id); if (chatsDb.seen.length > 300) chatsDb.seen.splice(0, 100);
    const text = m.type === 'text' ? str(m.text && m.text.body, CHAT_MAX) : ''; if (!text) { saveChats(); continue; }
    let chat = null, reply = text;
    const ex = text.match(/^#([A-Fa-f0-9]{4})\b[\s:,\-]*([\s\S]*)$/);
    if (ex) { chat = Object.values(chatsDb.chats).find(x => x.code === ex[1].toUpperCase()) || null; reply = ex[2].trim(); }
    else if (m.context && m.context.id) chat = chatsDb.chats[chatsDb.wa[m.context.id]] || null;
    if (!chat) {
      saveChats();
      try { await waSend(WA.owner, 'Reply to a customer message directly, or start your message with its code, for example: #A1B2 Hello!'); } catch {}
      continue;
    }
    if (!reply) { saveChats(); continue; }
    chat.human = Date.now(); addMsg(chat, 'agent', reply, { via: 'whatsapp' });
  }
}


/* ---------- AI assistant (optional: needs ANTHROPIC_API_KEY and the switch in Admin) ---------- */
async function aiReply(chat) {
  const P = productsFrom(state.published), pub = state.published;
  const shop = Object.values(P).filter(p => !p.hidden).map(p => `- ${p.name} (${p.vendor}): ${p.salePrice != null ? `sale $${p.salePrice} (was $${p.price})` : `$${p.price}`}; sizes ${p.sizes.join(', ')}${p.soldOut ? '; SOLD OUT' : ''}`).join('\n') || '(none)';
  const stores = pub.stores.map(x => `- ${x.name}: ${x.address}${x.hours ? ' · ' + x.hours : ''}${x.phone ? ' · ' + x.phone : ''}`).join('\n') || '(none listed)';
  const faqs = pub.faqs.map(f => `Q: ${f.q}\nA: ${f.a}`).join('\n\n');
  const system = 'You are the live chat assistant for the FIXO online shop ("Try the Look"). Reply briefly and politely, in the language the customer writes in, under 80 words. Use only the facts below. For orders, refunds, payments, delivery tracking or account problems, say a team member will reply soon. Never invent details, and never ask for passwords or card numbers.\n\n'
    + `Owner notes:\n${pub.settings.aiKnowledge || '(none)'}\n\nProducts:\n${shop}\n\nStores:\n${stores}\n\nHelp entries:\n${faqs}`;
  const msgs = [];
  for (const m of chat.messages.slice(-12)) {
    if (!m.text) continue;
    const role = m.from === 'visitor' ? 'user' : 'assistant';
    if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += '\n' + m.text;
    else msgs.push({ role, content: m.text });
  }
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return null;
  const r = await fetch(ANTHROPIC.url, {
    method: 'POST', headers: { 'x-api-key': ANTHROPIC.key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: ANTHROPIC.model, max_tokens: 300, system, messages: msgs }), signal: AbortSignal.timeout(8000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('AI service error ' + r.status);
  const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim();
  return text ? text.slice(0, CHAT_MAX) : null;
}

/* ---------- routes ---------- */
async function route(req, res) {
  try {
    const u = new URL(req.url, 'http://x'), p = u.pathname, m = req.method; let mm;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    const exempt = p === '/auth/apple/callback' || p === '/webhook/whatsapp';

    if (m !== 'GET' && m !== 'HEAD' && !exempt) {                // CSRF: same-origin JSON only
      const o = req.headers.origin;
      if (o) { try { if (new URL(o).host !== req.headers.host) return json(res, 403, { error: 'Cross-origin request blocked' }); } catch { return json(res, 403, { error: 'Bad origin' }); } }
      if (!/application\/json/.test(req.headers['content-type'] || '') && m !== 'DELETE') return json(res, 415, { error: 'JSON only' });
    }

    /* pages */
    if (m === 'GET' && (p === '/' || p === '/index.html')) {
      const html = PAGE.index || ''; if (!html) return json(res, 404, { error: 'Not found' });
      const inj = JSON.stringify(publicState()).replace(/</g, '\\u003c').replace(new RegExp(String.fromCharCode(0x2028), 'g'), '\\u2028').replace(new RegExp(String.fromCharCode(0x2029), 'g'), '\\u2029');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      const cat = JSON.stringify(catalogFrom(productsFrom(state.published), state.published.looks)).replace(/</g, '\\u003c').replace(new RegExp(String.fromCharCode(0x2028), 'g'), '\\u2028').replace(new RegExp(String.fromCharCode(0x2029), 'g'), '\\u2029');
      return res.end(html.replace('/*RW_STATE*/null', () => inj).replace('/*RW_CATALOG*/null', () => cat));
    }
    if (m === 'GET' && p === '/admin') {
      const html = PAGE.admin || ''; if (!html) return json(res, 404, { error: 'Not found' });
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY',
        'Content-Security-Policy': "default-src 'self'; img-src 'self' https: data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" });
      return res.end(html);
    }
    if (m === 'GET' && p === '/api/state') return json(res, 200, publicState());
    if (m === 'GET' && (mm = p.match(/^\/media\/([\w-]{1,40})$/))) {
      const f = await STORE.read('media-' + mm[1] + '.json');
      if (!f || !f.data) return json(res, 404, { error: 'Not found' });
      res.writeHead(200, { 'Content-Type': f.type, 'Content-Length': Buffer.byteLength(f.data, 'base64'), 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
      return res.end(Buffer.from(f.data, 'base64'));
    }

    /* reviews */
    if (m === 'POST' && p === '/api/reviews') {
      if (!hit('rv:' + ipOf(req), 5, 600000)) return json(res, 429, { error: 'Too many reviews. Please try again later.' });
      const b = await body(req), pid = str(b.productId, 60);
      const rating = Number(b.rating), name = str(b.name, 40), text = str(b.text, 500);
      if (!allProducts()[pid]) return bad(res, 'Unknown product');
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return bad(res, 'Please choose a rating.');
      if (!name || !text) return bad(res, 'Please add your name and a few words.');
      (state.reviews[pid] = state.reviews[pid] || []).unshift({ id: rid(6), rating, name, text, date: new Date().toISOString() });
      state.reviews[pid] = state.reviews[pid].slice(0, 100);
      save(); return json(res, 201, { ok: true });
    }

    /* customer accounts */
    if (m === 'GET' && p === '/api/account/me') return json(res, 200, { user: pubUser(userOf(req)) });
    if (m === 'POST' && p === '/api/account/register') {
      if (!hit('reg:' + ipOf(req), 8, 3600000)) return json(res, 429, { error: 'Too many sign-ups from this network. Try again later.' });
      const b = await body(req), email = str(b.email, 254).toLowerCase(), name = str(b.name, 60), pw = typeof b.password === 'string' ? b.password : '';
      if (!name) return bad(res, 'Please enter your name.');
      if (!emailOk(email)) return bad(res, 'Please enter a valid email.');
      if (pw.length < 8 || pw.length > 200) return bad(res, 'Password must be at least 8 characters.');
      if (byEmail.has(email)) return bad(res, 'We could not create an account with those details. Try logging in instead.');
      const user = { id: rid(12), email, name, hash: await hashPw(pw), providers: {}, created: Date.now() };
      usersDb.users[user.id] = user; byEmail.set(email, user.id); saveUsers();
      return json(res, 201, { user: pubUser(user) }, { 'Set-Cookie': userCookie(req, user) });
    }
    if (m === 'POST' && p === '/api/account/login') {
      const b = await body(req), email = str(b.email, 254).toLowerCase(), pw = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
      const key = 'ulogin:' + ipOf(req) + ':' + email, wait = locked(key, 6);
      if (wait) return json(res, 429, { error: `Too many attempts. Try again in ${wait} min.` });
      const user = usersDb.users[byEmail.get(email)];
      if (!DUMMY) DUMMY = await hashPw('dummy-password');
      const ok = user && user.hash ? await checkPw(pw, user.hash) : (await checkPw(pw, DUMMY), false);
      if (!ok) { hit(key, 99, 600000); return json(res, 401, { error: user && !user.hash ? 'This account uses Google or Apple sign-in.' : 'Wrong email or password.' }); }
      buckets.delete(key);
      return json(res, 200, { user: pubUser(user) }, { 'Set-Cookie': userCookie(req, user) });
    }
    if (m === 'POST' && p === '/api/account/logout') return json(res, 200, { ok: true }, { 'Set-Cookie': cookie('rw_user', '', { maxAge: 0, sameSite: 'Lax' }) });
    if (m === 'GET' && p === '/auth/google') return googleReady() ? oauthStart(req, res, 'google') : (res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }), res.end(page('Google sign-in is not set up', 'The shop owner has not connected Google sign-in yet. Please use your email.')));
    if (m === 'GET' && p === '/auth/apple') return appleReady() ? oauthStart(req, res, 'apple') : (res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }), res.end(page('Apple sign-in is not set up', 'The shop owner has not connected Apple sign-in yet. Please use your email.')));
    if (m === 'GET' && p === '/auth/google/callback' && googleReady()) return oauthFinish(req, res, 'google', u.searchParams.get('code'), u.searchParams.get('state'));
    if (m === 'POST' && p === '/auth/apple/callback' && appleReady()) {
      const f = new URLSearchParams((await rawBody(req, 50000)).toString('utf8'));
      return oauthFinish(req, res, 'apple', f.get('code'), f.get('state'), f.get('user'));
    }

    /* support chat */
    if (p.startsWith('/api/chat/')) {
      if (!state.published.settings.chatEnabled) return json(res, 404, { error: 'Chat is off' });
      if (m === 'POST' && p === '/api/chat/ai') {
        if (!state.published.settings.aiEnabled || !aiReady()) return json(res, 200, { message: null });
        if (!hit('ai:' + ipOf(req), 20, 600000)) return json(res, 429, { error: 'Too many requests' });
        const chat = visitorChat(req); if (!chat) return json(res, 200, { message: null });
        const last = chat.messages[chat.messages.length - 1];
        if (!last || last.from !== 'visitor') return json(res, 200, { message: null });
        if (chat.human && Date.now() - chat.human < 15 * 60e3) return json(res, 200, { message: null });   // a person is answering
        if (chat.messages.filter(x => x.via === 'ai').length >= 60) return json(res, 200, { message: null });
        try {
          const t = await aiReply(chat); if (!t) return json(res, 200, { message: null });
          const msg = addMsg(chat, 'agent', t, { via: 'ai' });
          return json(res, 201, { message: pubMsg(msg) });
        } catch (e) { console.error('AI reply failed:', e.message); return json(res, 502, { error: 'AI is unavailable right now.' }); }
      }
      if (m === 'GET' && p === '/api/chat/history') {
        const c = visitorChat(req);
        return json(res, 200, { exists: !!c, messages: c ? c.messages.slice(-100).map(pubMsg) : [] });
      }
      if (m === 'POST' && p === '/api/chat/send') {
        if (!hit('chat:' + ipOf(req), 30, 60000)) return json(res, 429, { error: 'You are sending messages too fast. Please wait a moment.' });
        const b = await body(req), text = str(b.text, CHAT_MAX);
        if (!text) return bad(res, 'Please type a message.');
        const acct = userOf(req);
        let chat = visitorChat(req), headers = {};
        if (!chat) {
          const ids = Object.keys(chatsDb.chats);
          if (ids.length >= 1000) { const old = ids.sort((a, z) => chatsDb.chats[a].updated - chatsDb.chats[z].updated)[0]; delete chatsDb.chats[old]; }
          chat = { id: rid(12), code: newCode(), name: 'Guest', created: Date.now(), updated: Date.now(), unread: 0, messages: [] };
          chatsDb.chats[chat.id] = chat;
          headers['Set-Cookie'] = cookie('rw_chat', chat.id, { maxAge: CHAT_TTL / 1000, sameSite: 'Lax', secure: HTTPS_SITE || req.headers['x-forwarded-proto'] === 'https' });
        }
        chat.name = acct ? acct.name : (str(b.name, 40) || chat.name || 'Guest');
        const msg = addMsg(chat, 'visitor', text);
        await forwardToWhatsApp(chat, msg);   // awaited: serverless hosts stop unfinished background work
        return json(res, 201, { message: pubMsg(msg) }, headers);
      }
    }

    /* WhatsApp webhook */
    if (p === '/webhook/whatsapp') {
      if (m === 'GET') {
        const ok = u.searchParams.get('hub.mode') === 'subscribe' && WA.verify && safeEq(u.searchParams.get('hub.verify_token') || '', WA.verify);
        if (!ok) return json(res, 403, { error: 'Forbidden' });
        res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end(String(u.searchParams.get('hub.challenge') || ''));
      }
      if (m === 'POST') {
        const raw = await rawBody(req, 300000);
        if (!WA.secret) { console.error('Webhook rejected: WA_APP_SECRET is not set'); return json(res, 403, { error: 'Not configured' }); }
        const want = 'sha256=' + crypto.createHmac('sha256', WA.secret).update(raw).digest('hex');
        if (!safeEq(req.headers['x-hub-signature-256'] || '', want)) return json(res, 401, { error: 'Bad signature' });
        res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok');
        try { await processWhatsApp(JSON.parse(raw.toString('utf8'))); } catch (e) { console.error('webhook error:', e.message); }
        return;
      }
    }

    /* admin login */
    if (m === 'POST' && p === '/api/login') {
      const ip = ipOf(req), b = await body(req), wait = locked('fail:' + ip, 5);
      if (wait) return json(res, 429, { error: `Too many attempts. Try again in ${wait} min.` });
      const ok = crypto.timingSafeEqual(sha(b.password ?? ''), sha(PASSWORD));
      if (!ok) { hit('fail:' + ip, 99, 600000); await new Promise(r => setTimeout(r, 500)); return json(res, 401, { error: 'Wrong password' }); }
      buckets.delete('fail:' + ip);
      const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
      return json(res, 200, { ok: true }, { 'Set-Cookie': cookie('rw_admin', makeToken(), { maxAge: SESSION_MS / 1000, secure }) });
    }
    if (m === 'POST' && p === '/api/logout') return json(res, 200, { ok: true }, { 'Set-Cookie': cookie('rw_admin', '', { maxAge: 0 }) });

    /* admin */
    if (p.startsWith('/api/admin/')) {
      if (!authed(req)) return json(res, 401, { error: 'Not signed in' });
      if (m === 'POST' && p === '/api/admin/upload') {
        const b = await body(req, 6000000);
        const mt = String(b.data || '').match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
        if (!mt) return bad(res, 'Please choose a JPG, PNG, WebP or GIF image.');
        if (Buffer.byteLength(mt[2], 'base64') > 4500000) return bad(res, 'That image is too large. Try a smaller photo.');
        const id = rid(8);
        await STORE.write('media-' + id + '.json', { type: mt[1], data: mt[2] });
        return json(res, 201, { url: '/media/' + id });
      }
      if (m === 'GET' && p === '/api/admin/state') {
        const sizes = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, v.sizes]));
        return json(res, 200, { state: adminState(), defaults: Object.keys(BASE), sizes, defaultGallery: defaultGallery(), info: { ai: aiReady(), draft: hasDraft(),
          customers: Object.keys(usersDb.users).length, relay: waReady(), webhookUrl: PUBLIC_URL + '/webhook/whatsapp', webhookSecret: !!WA.secret, webhookVerify: !!WA.verify,
          google: googleReady(), apple: appleReady(), googleRedirect: PUBLIC_URL + '/auth/google/callback', appleRedirect: PUBLIC_URL + '/auth/apple/callback', owner: WA.owner ? '+' + WA.owner.slice(0, 2) + '•••' + WA.owner.slice(-3) : '' } });
      }

      if (m === 'POST' && p === '/api/admin/publish') {
        state.published = snapshotOf(state); save(); return json(res, 200, { ok: true });
      }
      if (m === 'POST' && p === '/api/admin/discard') {
        const P = JSON.parse(JSON.stringify(state.published));
        DRAFT_KEYS.forEach(k => { state[k] = P[k]; }); save(); return json(res, 200, { ok: true });
      }
      if (m === 'PUT' && p === '/api/admin/settings') {
        const b = await body(req), s = {};
        s.announcement = str(b.announcement, 160); s.shopTitle = str(b.shopTitle, 60); s.shopSub = str(b.shopSub, 200); s.chatWelcome = str(b.chatWelcome, 200);
        s.chatEnabled = b.chatEnabled !== false;
        s.aiEnabled = b.aiEnabled === undefined ? !!state.settings.aiEnabled : !!b.aiEnabled;
        s.aiKnowledge = b.aiKnowledge === undefined ? String(state.settings.aiKnowledge || '') : str(b.aiKnowledge, 6000);
        for (const k of ['tiktok', 'instagram', 'facebook', 'youtube', 'x']) { const v = https(b[k]); if (v === null) return bad(res, `${k} link must start with https://`); s[k] = v; }
        const wa = str(b.whatsapp, 30).replace(/[^\d]/g, '');
        if (wa && (wa.length < 6 || wa.length > 15)) return bad(res, 'WhatsApp number must be 6–15 digits (with country code).');
        s.whatsapp = wa;
        state.settings = s; save(); return json(res, 200, { ok: true });
      }

      const productFields = async (b, cur) => {
        const o = {};
        o.name = str(b.name, 80); o.vendor = str(b.vendor, 60) || 'FIXO'; o.description = str(b.description, 300);
        if (!o.name) return { err: 'Name is required.' };
        const price = Number(b.price);
        if (!money2(price) || price <= 0) return { err: 'Price must be a number above 0 with at most 2 decimals.' };
        o.price = Math.round(price * 100) / 100;
        if (b.salePrice === '' || b.salePrice == null) o.salePrice = null;
        else {
          const sp = Number(b.salePrice);
          if (!money2(sp)) return { err: 'Sale price must be a number with at most 2 decimals.' };
          if (sp >= o.price) return { err: 'Sale price must be lower than the normal price.' };
          o.salePrice = Math.round(sp * 100) / 100;
        }
        const img = imgUrl(b.image); if (!img) return { err: 'Please add a photo for this product.' };
        o.image = img;
        if (Array.isArray(b.sizes)) {
          const sz = [...new Set(b.sizes.map(x => str(String(x), 6)).filter(Boolean))];
          if (!sz.length || sz.length > 20) return { err: 'Add between 1 and 20 sizes.' };
          o.sizes = sz;
        } else o.sizes = cur ? cur.sizes : APPAREL;
        o.hidden = !!b.hidden; o.soldOut = !!b.soldOut; o.isNew = !!b.isNew; o.gift = !!b.gift;
        const c = b.categories || {}; o.categories = { men: !!c.men, women: !!c.women, kids: !!c.kids };
        return { o };
      };
      if (m === 'POST' && p === '/api/admin/products') {
        const b = await body(req, 60000);
        if (Object.values(state.products).filter(x => x && x.custom).length >= 200) return bad(res, 'You can add up to 200 products.');
        const r = await productFields(b, null); if (r.err) return bad(res, r.err);
        const id = 'p-' + rid(4);
        state.products[id] = Object.assign(r.o, { custom: true, salePrice: r.o.salePrice });
        save(); return json(res, 201, { ok: true, id });
      }
      if ((mm = p.match(/^\/api\/admin\/products\/([\w-]+)$/))) {
        const id = mm[1], all = allProducts(); if (!all[id]) return json(res, 404, { error: 'Unknown product' });
        if (m === 'DELETE') {
          if (all[id].custom) {
            delete state.products[id]; delete state.stock[id];
            state.looks.forEach(l => { l.pieces = l.pieces.filter(x => x.pid !== id); });
            state.gallery = state.gallery.map(g => g.productId === id ? Object.assign({}, g, { productId: null }) : g);
          } else delete state.products[id];          // a built-in piece goes back to its original settings
          save(); return json(res, 200, { ok: true });
        }
        if (m === 'PUT') {
          const b = await body(req, 60000);
          const r = await productFields(b, all[id]); if (r.err) return bad(res, r.err);
          state.products[id] = Object.assign(r.o, all[id].custom ? { custom: true } : {});
          if (!all[id].custom) { /* keep built-in flag implicit */ }
          save(); return json(res, 200, { ok: true });
        }
      }
      if ((mm = p.match(/^\/api\/admin\/stock\/([\w-]+)$/)) && m === 'PUT') {
        const id = mm[1]; const all = allProducts(); if (!all[id]) return json(res, 404, { error: 'Unknown product' });
        const b = await body(req), out = {};
        for (const sz of all[id].sizes) {
          const v = b.stock && b.stock[sz];
          if (v === null || v === '' || v === undefined) continue;
          const n = Number(v); if (!Number.isInteger(n) || n < 0 || n > 99999) return bad(res, `Stock for size ${sz} must be a whole number from 0 to 99999.`);
          out[sz] = n;
        }
        if (Object.keys(out).length) state.stock[id] = out; else delete state.stock[id];
        save(); return json(res, 200, { ok: true });
      }
      if (m === 'PUT' && p === '/api/admin/gallery') {
        const b = await body(req, 300000); if (!Array.isArray(b.items) || b.items.length > 120) return bad(res, 'Gallery can hold up to 120 images.');
        const out = [];
        for (const it of b.items) {
          const category = ['men', 'women', 'kids'].includes(it.category) ? it.category : null; if (!category) return bad(res, 'Each image needs a category.');
          const image = imgUrl(it.image); if (!image) return bad(res, 'Each image needs a photo or a link starting with https://');
          const look = it.look === null || it.look === '' || it.look === undefined ? null : Number(it.look);
          if (look !== null && !(Number.isInteger(look) && look >= 0 && look <= 5)) return bad(res, 'Bad look number.');
          const productId = it.productId ? str(it.productId, 60) : null; if (productId && !allProducts()[productId]) return bad(res, 'Unknown product.');
          out.push({ id: idOk(it.id) ? it.id : rid(5), category, image, title: str(it.title, 80), look, productId });
        }
        state.gallery = out; save(); return json(res, 200, { ok: true, items: out });
      }
      if (m === 'PUT' && p === '/api/admin/looks') {
        const b = await body(req, 100000); if (!Array.isArray(b.items) || b.items.length !== 6) return bad(res, 'Looks must come in sets of six.');
        const all = allProducts(), out = [];
        for (const it of b.items) {
          const name = str(it.name, 60); if (!name) return bad(res, 'Each look needs a name.');
          const image = imgUrl(it.image); if (!image) return bad(res, `Look "${name}" needs a photo.`);
          const pieces = Array.isArray(it.pieces) ? it.pieces : [];
          if (pieces.length > 6) return bad(res, 'Up to 6 pieces per look.');
          const pc = [];
          for (const x of pieces) {
            const pid = str(x && x.pid, 60); if (!all[pid]) return bad(res, 'Unknown piece in a look.');
            const px = Number(x.x), py = Number(x.y);
            if (!Number.isFinite(px) || !Number.isFinite(py)) return bad(res, 'Pin positions must be numbers.');
            pc.push({ pid, x: Math.max(0, Math.min(100, Math.round(px))), y: Math.max(0, Math.min(100, Math.round(py))) });
          }
          out.push({ name, description: str(it.description, 140), image, pieces: pc });
        }
        state.looks = out; save(); return json(res, 200, { ok: true, items: out });
      }
      if (m === 'PUT' && p === '/api/admin/stores') {
        const b = await body(req, 100000); if (!Array.isArray(b.items) || b.items.length > 50) return bad(res, 'Up to 50 stores.');
        const out = [];
        for (const it of b.items) {
          const name = str(it.name, 80); if (!name) return bad(res, 'Each store needs a name.');
          const mapUrl = https(it.mapUrl); if (mapUrl === null) return bad(res, 'Map link must start with https://');
          out.push({ id: idOk(it.id) ? it.id : rid(5), name, address: str(it.address, 160), hours: str(it.hours, 120), phone: str(it.phone, 30).replace(/[^\d+()\-\s]/g, ''), mapUrl });
        }
        state.stores = out; save(); return json(res, 200, { ok: true, items: out });
      }
      if (m === 'PUT' && p === '/api/admin/faqs') {
        const b = await body(req, 100000); if (!Array.isArray(b.items) || b.items.length > 30) return bad(res, 'Up to 30 help entries.');
        const out = [];
        for (const it of b.items) {
          const q = str(it.q, 140), a = str(it.a, 1000); if (!q || !a) return bad(res, 'Each help entry needs a question and an answer.');
          out.push({ id: idOk(it.id) ? it.id : rid(5), q, a });
        }
        state.faqs = out; save(); return json(res, 200, { ok: true, items: out });
      }
      if ((mm = p.match(/^\/api\/admin\/reviews\/([\w-]+)\/(\w+)$/)) && m === 'DELETE') {
        const l = state.reviews[mm[1]]; if (!l) return json(res, 404, { error: 'Not found' });
        const n = l.filter(r => r.id !== mm[2]); if (n.length === l.length) return json(res, 404, { error: 'Not found' });
        state.reviews[mm[1]] = n; save(); return json(res, 200, { ok: true });
      }

      /* chats */
      if (m === 'GET' && p === '/api/admin/chats') {
        const list = Object.values(chatsDb.chats).sort((a, z) => z.updated - a.updated).map(c => {
          const l = c.messages[c.messages.length - 1];
          return { id: c.id, code: c.code, name: c.name, updated: c.updated, unread: c.unread || 0, count: c.messages.length, last: l ? { from: l.from, text: l.text.slice(0, 120), ts: l.ts } : null };
        });
        return json(res, 200, { chats: list });
      }
      if ((mm = p.match(/^\/api\/admin\/chats\/([a-f0-9]{24})$/))) {
        const c = chatsDb.chats[mm[1]]; if (!c) return json(res, 404, { error: 'Not found' });
        if (m === 'GET') { if (c.unread) { c.unread = 0; saveChats(); } return json(res, 200, { chat: { id: c.id, code: c.code, name: c.name, messages: c.messages } }); }
        if (m === 'DELETE') { delete chatsDb.chats[c.id]; saveChats();  return json(res, 200, { ok: true }); }
      }
      if ((mm = p.match(/^\/api\/admin\/chats\/([a-f0-9]{24})\/reply$/)) && m === 'POST') {
        const c = chatsDb.chats[mm[1]]; if (!c) return json(res, 404, { error: 'Not found' });
        const text = str((await body(req)).text, CHAT_MAX); if (!text) return bad(res, 'Type a reply first.');
        c.unread = 0; c.human = Date.now(); const msg = addMsg(c, 'agent', text, { via: 'admin' });
        return json(res, 201, { message: msg });
      }
    }
    json(res, 404, { error: 'Not found' });
  } catch (e) {
    if (!res.headersSent) json(res, e.code === 413 || e.code === 400 ? e.code : 500, { error: e.code ? e.message : 'Server error' });
    if (!e.code) console.error(e);
  }
}

/* ---------- entry: one request ---------- */
let queue = Promise.resolve();   // one request at a time per instance: saves never overwrite each other
function handle(req, res) {
  const job = queue.then(() => run(req, res));
  queue = job.catch(() => {});
  return job;
}
async function run(req, res) {
  try { await loadAll(); await route(req, res); }
  catch (e) { if (!res.headersSent) json(res, 500, { error: 'Server error' }); console.error(e); }
  finally {
    try { await flush(); } catch (e) { console.error('save failed', e.message); }
    if (!res.writableEnded) res.end();
  }
}
function init(storage, pages) { STORE = storage; PAGE = Object.assign({ index: null, admin: null }, pages || {}); }
module.exports = { init, handle, get generatedPassword() { return generated ? PASSWORD : null; }, get publicUrl() { return PUBLIC_URL; }, waReady, googleReady, appleReady };

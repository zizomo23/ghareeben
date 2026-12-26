const http = require('http');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const express = require('express');
const compression = require('compression');
const { GAME_IDS, createGame, actGame, viewGame } = require('./games');
const { WebSocketServer, WebSocket } = require('ws');

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 3000;
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const MAX_CONN_PER_IP = Number(process.env.MAX_CONN_PER_IP) || 10;
// Extra allowed origins for WebSocket (comma separated), e.g. https://example.com
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const GAME_INVITE_LIMIT = Number(process.env.GAME_INVITE_LIMIT) || 8;
const MAX_IMAGE_CHARS = 1500000;
const MAX_AVATAR_CHARS = 150000;
const MAX_AUDIO_CHARS = 1400000;
const AUDIO_RE =
  /^data:audio\/(?:webm|ogg|mp4|mpeg|aac|x-m4a|wav)(?:;codecs=[A-Za-z0-9.,=-]+)?;base64,[A-Za-z0-9+/=]+$/;
const IMAGE_RE = /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;

const wss = new WebSocketServer({
  server,
  maxPayload: 2 * 1024 * 1024,
  verifyClient: (info, done) => {
    const origin = info.origin || info.req.headers.origin;
    if (!origin) return done(true); // non-browser clients
    try {
      const originHost = new URL(origin).host;
      if (originHost === info.req.headers.host || ALLOWED_ORIGINS.includes(origin)) {
        return done(true);
      }
    } catch {
      // fallthrough
    }
    return done(false, 403, 'Forbidden origin');
  }
});

if (TRUST_PROXY) app.set('trust proxy', true);
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
      "font-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' ws: wss:; " +
      "frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  );
  next();
});

// gzip/brotli-friendly responses: much smaller downloads on slow Wi-Fi
app.use(compression());

const PUBLIC_DIR = path.join(__dirname, 'public');
const ICON_FILES = ['favicon.svg', 'favicon.ico', 'favicon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];

// Cache-busting: /app.js?v=<hash> can be cached for a year, a new deploy changes the hash automatically.
function assetVersion(file) {
  try {
    return crypto.createHash('md5').update(fs.readFileSync(path.join(PUBLIC_DIR, file))).digest('hex').slice(0, 8);
  } catch {
    return '0';
  }
}

// ---- search-engine friendliness ----
// SITE_URL wins; on Render the service's own public URL is provided automatically as RENDER_EXTERNAL_URL
const SITE_URL = (process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const GSC_TOKEN = /^[A-Za-z0-9_-]{10,100}$/.test(process.env.GOOGLE_SITE_VERIFICATION || '') ? process.env.GOOGLE_SITE_VERIFICATION : '';
const GSC_META = GSC_TOKEN ? `<meta name="google-site-verification" content="${GSC_TOKEN}" />` : '';

function buildPage(file) {
  let html = fs.readFileSync(path.join(PUBLIC_DIR, file), 'utf8');
  for (const f of ['styles.css', 'app.js', 'games.js', 'extras.js', 'calls.js', ...ICON_FILES, 'site.webmanifest']) {
    html = html.split(`"/${f}"`).join(`"/${f}?v=${assetVersion(f)}"`);
  }
  return html.split('__SITE_URL__').join(SITE_URL).split('__GSC_META__').join(GSC_META);
}

const indexHtml = buildPage('index.html');
const aboutHtml = buildPage('about.html');
const lastmod = (file) => {
  try {
    return fs.statSync(path.join(PUBLIC_DIR, file)).mtime.toISOString().slice(0, 10);
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

app.get('/robots.txt', (_req, res) => {
  res.type('text/plain; charset=utf-8').set('Cache-Control', 'public, max-age=3600');
  res.send(`User-agent: *\nAllow: /\nDisallow: /health\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (_req, res) => {
  res.type('application/xml; charset=utf-8').set('Cache-Control', 'public, max-age=3600');
  res.send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      `  <url><loc>${SITE_URL}/</loc><lastmod>${lastmod('index.html')}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n` +
      `  <url><loc>${SITE_URL}/about</loc><lastmod>${lastmod('about.html')}</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>\n` +
      `</urlset>\n`
  );
});

app.get('/about', (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(aboutHtml);
});
app.get('/about.html', (_req, res) => res.redirect(301, '/about'));

// The web manifest points at the icons: give those URLs a version too so installed/pinned icons refresh.
const manifestJson = (() => {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'site.webmanifest'), 'utf8'));
    m.icons = (m.icons || []).map((icon) => ({ ...icon, src: `${icon.src}?v=${assetVersion(icon.src.replace(/^\//, ''))}` }));
    return JSON.stringify(m);
  } catch {
    return '{}';
  }
})();

app.get('/site.webmanifest', (_req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(manifestJson);
});

app.get(['/', '/index.html'], (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(indexHtml);
});

app.use(
  express.static(PUBLIC_DIR, {
    etag: true,
    index: false,
    setHeaders(res, filePath) {
      if (/\.woff2$/i.test(filePath) || (res.req && res.req.query && res.req.query.v)) {
        // fonts, and anything requested with ?v=<hash> (the hash changes whenever the file changes)
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        // un-versioned icons/files: always re-check (a cheap 304 when unchanged)
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  })
);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', online: clients.size });
});

const ICEBREAKERS = [
  'لو تقدر تسافر أي مكان في العالم دلوقتي حالاً، هتختار تروح فين وليه؟',
  'لو حياتك كانت فيلم، عنوانه هيكون إيه ومين الممثل اللي هيعمل دورك؟',
  'إيه الحاجة الغريبة اللي بتعملها لما تكون لوحدك ومحدش شايفك؟',
  'لو صحيت بكره لقيت معاك قدرة خارقة واحدة بس، هتختار إيه وهتستخدمها إزاي؟',
  'إيه أكتر أكلة مستعد تاكلها كل يوم لمدة أسبوع من غير ما تزهق؟',
  'لو تقدر تبعت رسالة لنفسك وأنت عندك 15 سنة من 5 كلمات بس، هتقوله إيه؟',
  'إيه أكتر فيلم أو مسلسل شفته وأثر في تفكيرك لفترة طويلة؟',
  'لو هتفتح كافيه أو مشروع صغير بكرة، هتسميه إيه وهتقدم فيه إيه؟',
  'إيه أكتر أغنية بتسمعها اليومين دول وحاسس إنها بتحكي مودك؟',
  'لو معاك تذكرة سفر ذهاب وعودة لأي زمن في الماضي أو المستقبل، هتروح سنة كام؟',
  'بتفضل السهر بالليل ولا الصحيان بدري؟ وإيه طقوسك المفضلة في الوقت ده؟',
  'إيه أكتر صدفة حلوة حصلتلك في حياتك ومكنتش متوقعها خالص؟',
  'لو مضطر تعيش في عالم كرتون أو لعبة فيديو لمدة شهر، هتختار أي عالم؟',
  'إيه الحاجة الصغيرة اللي لو حصلتلك النهاردة هتفرحك جداً؟',
  'لو تقدر تتعلم لغة أو مهارة جديدة في ليلة واحدة، هتختار إيه؟',
  'إيه أكتر نصيحة سمعتها وفرقت معاك فعلاً، ومين اللي قالها لك؟',
  'لو هتختار تعيش في مدينة ساحلية هادية ولا مدينة كبيرة زحمة ومليانة حياة؟',
  'إيه أكتر موقف محرج حصلك وبتضحك عليه كل ما تفتكره دلوقتي؟',
  'لو تقدر تقعد تشرب قهوة أو شاي مع أي شخصية تاريخية أو مشهورة، هتختار مين؟',
  'إيه الصفة اللي بتخليك ترتاح لأي شخص غريب من أول كلام معاه؟',
  'لو الكهربا قطعت عن العالم كله يومين، هتقضي وقتك إزاي؟',
  'إيه الحلم اللي لسه مكسوف تحكيه للناس بس نفسك تحققه؟'
];

/** @type {Map<WebSocket, { id: string, alias: string, country: string, gender: string, interests: string[], partner: WebSocket | null, searching: boolean, queuedAt: number, blockedIds: Set<string>, lastMsgTime: number, msgCountWindow: number, isAlive: boolean, rpsChoice: string | null }>} */
const clients = new Map();

/** @type {WebSocket[]} */
const waitingQueue = [];

/** connections per IP */
const ipCounts = new Map();

/** clientId -> { until: number } temporary bans after repeated reports */
const tempBans = new Map();
/** clientId -> Map<reporterId, timestamp> */
const reportLog = new Map();
const REPORTS_TO_BAN = 3;
const REPORT_WINDOW_MS = 60 * 60 * 1000;
const BAN_MS = 60 * 60 * 1000;

function getIp(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff) return xff.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

/** Sliding window limiter. Returns true when the action is allowed. */
function allow(state, key, max, windowMs) {
  const now = Date.now();
  const arr = (state.limits[key] = (state.limits[key] || []).filter((t) => now - t < windowMs));
  if (arr.length >= max) return false;
  arr.push(now);
  return true;
}

function sanitizeClientId(raw) {
  if (typeof raw !== 'string') return '';
  return /^[A-Za-z0-9_-]{8,64}$/.test(raw) ? raw : '';
}

function isBanned(clientId) {
  const ban = tempBans.get(clientId);
  if (!ban) return false;
  if (ban.until <= Date.now()) {
    tempBans.delete(clientId);
    return false;
  }
  return true;
}

function randomFrom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function sendJson(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastStats() {
  const payload = {
    type: 'stats',
    online: clients.size,
    waiting: waitingQueue.length
  };
  for (const ws of clients.keys()) {
    sendJson(ws, payload);
  }
}

function removeFromQueue(ws) {
  const idx = waitingQueue.indexOf(ws);
  if (idx !== -1) {
    waitingQueue.splice(idx, 1);
  }
}

function sanitizeInterests(raw) {
  if (!Array.isArray(raw)) return [];
  const cleaned = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const tag = item.trim().slice(0, 24);
    if (tag && !cleaned.includes(tag)) {
      cleaned.push(tag);
    }
    if (cleaned.length >= 6) break;
  }
  return cleaned;
}

function sanitizeAvatar(raw) {
  if (typeof raw !== 'string') return '';
  if (raw.length > MAX_AVATAR_CHARS) return '';
  return IMAGE_RE.test(raw) ? raw : '';
}

const MSG_ID_RE = /^[a-z0-9]{6,24}$/;
const REACTION_SET = new Set(['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '👏']);

function sanitizeMsgId(raw) {
  return typeof raw === 'string' && MSG_ID_RE.test(raw) ? raw : '';
}

function sanitizeReply(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = sanitizeMsgId(raw.id);
  if (!id) return null;
  const kind = raw.kind === 'image' || raw.kind === 'voice' ? raw.kind : 'text';
  const text = typeof raw.text === 'string' ? raw.text.slice(0, 100) : '';
  return { id, kind, text, own: Boolean(raw.own) };
}

function sanitizeAudio(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_AUDIO_CHARS) return '';
  return AUDIO_RE.test(raw) ? raw : '';
}

function publicId(secret) {
  return crypto.createHash('sha256').update(`sodfa:${secret}`).digest('hex').slice(0, 32);
}

function sanitizeImage(raw) {
  if (typeof raw !== 'string') return '';
  if (raw.length > MAX_IMAGE_CHARS) return '';
  return IMAGE_RE.test(raw) ? raw : '';
}

function sanitizeProfile(data) {
  const hideName = Boolean(data.hideName);
  const rawAlias = typeof data.alias === 'string' ? data.alias.trim().slice(0, 24) : '';
  const alias = hideName || !rawAlias ? 'مجهول' : rawAlias;

  const hideCountry = Boolean(data.hideCountry);
  const rawCountry = typeof data.country === 'string' ? data.country.trim().slice(0, 32) : '';
  const country = hideCountry ? '' : rawCountry;

  const rawGender = typeof data.gender === 'string' ? data.gender.trim() : '';
  const gender = rawGender === 'male' || rawGender === 'female' ? rawGender : '';

  const avatar = sanitizeAvatar(data.avatar);

  return { alias, country, gender, avatar };
}

function getCommonInterests(a, b) {
  const setB = new Set(b.map((s) => s.toLowerCase()));
  return a.filter((tag) => setB.has(tag.toLowerCase()));
}

function endPartnership(ws, reason = 'ended') {
  const state = clients.get(ws);
  if (!state || !state.partner) return;

  const partnerWs = state.partner;
  const partnerState = clients.get(partnerWs);

  clearGame(state.pair);
  clearCall(state.pair);
  state.partner = null;
  state.pair = null;
  if (partnerState) {
    partnerState.partner = null;
    partnerState.pair = null;
    sendJson(partnerWs, { type: 'partner_left', reason });
  }
  refreshPresence(ws);
  refreshPresence(partnerWs);
}

function registerReport(targetId, reporterId) {
  if (!targetId || targetId === reporterId) return;
  const now = Date.now();
  const log = reportLog.get(targetId) || new Map();
  for (const [rid, ts] of log) {
    if (now - ts > REPORT_WINDOW_MS) log.delete(rid);
  }
  log.set(reporterId, now);
  reportLog.set(targetId, log);
  console.log(`[report] target=${targetId.slice(0, 8)} distinct_reporters=${log.size}`);
  if (log.size >= REPORTS_TO_BAN) {
    tempBans.set(targetId, { until: now + BAN_MS });
    reportLog.delete(targetId);
    console.log(`[ban] target=${targetId.slice(0, 8)} for ${BAN_MS / 60000} min`);
  }
}

function tryMatch(ws) {
  const state = clients.get(ws);
  if (!state || !state.searching || state.partner || ws.readyState !== WebSocket.OPEN) {
    return false;
  }

  let bestCandidate = null;
  let bestScore = -1;
  let bestCommon = [];

  for (const candidateWs of waitingQueue) {
    if (candidateWs === ws) continue;
    if (candidateWs.readyState !== WebSocket.OPEN) continue;

    const candidate = clients.get(candidateWs);
    if (!candidate || !candidate.searching || candidate.partner) continue;
    if (state.blockedIds.has(candidate.clientId) || candidate.blockedIds.has(state.clientId)) continue;
    if (isBanned(candidate.clientId)) continue;

    const common = getCommonInterests(state.interests, candidate.interests);
    const score = common.length;

    if (score > bestScore) {
      bestScore = score;
      bestCandidate = candidateWs;
      bestCommon = common;
    }
  }

  if (!bestCandidate) {
    return false;
  }

  pairUp(ws, bestCandidate, { common: bestCommon, icebreaker: randomFrom(ICEBREAKERS) });
  return true;
}

function pairUp(wsA, wsB, { common = [], icebreaker = '', friend = false } = {}) {
  const a = clients.get(wsA);
  const b = clients.get(wsB);
  removeFromQueue(wsA);
  removeFromQueue(wsB);
  a.searching = false;
  b.searching = false;
  a.directInvite = null;
  b.directInvite = null;
  a.partner = wsB;
  b.partner = wsA;
  const pair = { players: [wsA, wsB], game: null, friendReq: null, call: null };
  a.pair = pair;
  b.pair = pair;

  const payload = (other) => ({
    type: 'matched',
    partnerAlias: other.alias,
    partnerCountry: other.country,
    partnerGender: other.gender,
    partnerAvatar: other.avatar,
    commonInterests: common,
    icebreaker,
    friend,
    partnerId: friend ? other.clientId : ''
  });
  sendJson(wsA, payload(b));
  sendJson(wsB, payload(a));

  refreshPresence(wsA);
  refreshPresence(wsB);
  broadcastStats();
}

/* ---------------- games (invite -> accept -> play) ---------------- */

function sendBoth(pair, payload) {
  for (const w of pair.players) sendJson(w, payload);
}

function clearGame(pair) {
  if (!pair || !pair.game) return;
  const game = pair.game;
  clearTimeout(game.expire);
  for (const t of game.timers) clearTimeout(t);
  game.timers.clear();
  pair.game = null;
}

function broadcastGame(pair) {
  const game = pair.game;
  if (!game || game.status !== 'active') return;
  const now = Date.now();
  game.players.forEach((w, slot) => {
    sendJson(w, { type: 'game_state', game: game.type, view: viewGame(game.g, slot, now) });
  });
}

function scheduleGameDelays(pair) {
  const game = pair.game;
  if (!game || game.status !== 'active') return;
  for (const d of game.g.delays.splice(0)) {
    const timer = setTimeout(() => {
      game.timers.delete(timer);
      if (pair.game !== game) return;
      const changed = actGame(game.g, -1, d.a, Date.now());
      scheduleGameDelays(pair);
      if (changed) broadcastGame(pair);
    }, d.ms);
    game.timers.add(timer);
  }
}

function sanitizeAction(a) {
  const out = { t: '' };
  if (!a || typeof a !== 'object') return out;
  out.t = typeof a.t === 'string' ? a.t.slice(0, 12) : '';
  for (const k of ['i', 'c', 'n']) if (typeof a[k] === 'number') out[k] = a[k];
  if (typeof a.c === 'string') out.c = a.c.slice(0, 10);
  if (typeof a.l === 'string') out.l = a.l.slice(0, 2);
  if (typeof a.kind === 'string') out.kind = a.kind.slice(0, 8);
  if (typeof a.p === 'string') out.p = a.p.slice(0, 600);
  return out;
}

/* ---------------- friends (private presence only) ---------------- */

/** public id -> sockets */
const byPublicId = new Map();

function setPublicId(ws, state, id) {
  if (state.clientId && byPublicId.has(state.clientId)) {
    byPublicId.get(state.clientId).delete(ws);
  }
  state.clientId = id;
  if (!byPublicId.has(id)) byPublicId.set(id, new Set());
  byPublicId.get(id).add(ws);
}

/** Every open socket of this public id (a friend may have several tabs, or a stale one after a network drop). */
function socketsOf(id) {
  return [...(byPublicId.get(id) || [])].filter((w) => w.readyState === WebSocket.OPEN && clients.has(w));
}

/** The friend's sockets, only when the friendship is mutual. */
function mutualSockets(state, friendId) {
  return socketsOf(friendId).filter((w) => clients.get(w).friendIds.has(state.clientId));
}

/** me = chatting with me, stranger = chatting with someone else, searching, free = active now, away = app in background */
function friendStatus(state, friendId) {
  const list = mutualSockets(state, friendId).map((w) => clients.get(w));
  if (!list.length) return '';
  if (list.some((st) => st.partner && clients.get(st.partner)?.clientId === state.clientId)) return 'me';
  if (list.some((st) => st.partner)) return 'stranger';
  if (list.some((st) => st.searching)) return 'searching';
  return list.some((st) => !st.hidden) ? 'free' : 'away';
}

function sendPresence(ws) {
  const state = clients.get(ws);
  if (!state || !state.hello) return;
  const map = {};
  for (const id of state.friendIds) {
    const status = friendStatus(state, id);
    if (status) map[id] = status;
  }
  sendJson(ws, { type: 'friends_online', map });
}

/** Send my own list, then let my friends see my new status too. */
function refreshPresence(ws, extraIds = []) {
  const state = clients.get(ws);
  if (!state || !state.hello) return;
  sendPresence(ws);
  for (const id of new Set([...state.friendIds, ...extraIds])) {
    for (const w of socketsOf(id)) if (w !== ws) sendPresence(w);
  }
}

/** Tell the invited friend's tabs that a chat invitation is no longer valid. */
function cancelInvite(state) {
  if (!state.directInvite) return;
  for (const w of socketsOf(state.directInvite.toId)) sendJson(w, { type: 'friend_chat_closed', id: state.clientId });
  state.directInvite = null;
}

/** Name/avatar for friend chats: the person may not have searched for anyone since opening the site. */
function applyProfile(state, raw) {
  if (!raw || typeof raw !== 'object') return;
  Object.assign(state, sanitizeProfile(raw));
}

/* ---------------- voice calls (signalling only, the audio goes peer to peer) ---------------- */

const CALL_RING_MS = 30000;

/** STUN is enough on many networks; set TURN_URL/TURN_USER/TURN_PASS to make calls work everywhere and hide IPs. */
function iceConfig() {
  const { TURN_URL, TURN_USER, TURN_PASS } = process.env;
  if (TURN_URL && TURN_USER && TURN_PASS) {
    return {
      iceServers: [{ urls: TURN_URL.split(',').map((u) => u.trim()).filter(Boolean), username: TURN_USER, credential: TURN_PASS }],
      iceTransportPolicy: 'relay'
    };
  }
  return { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
}

function clearCall(pair) {
  if (!pair || !pair.call) return;
  clearTimeout(pair.call.timer);
  pair.call = null;
}

function sanitizeSignal(data) {
  const { sdp, candidate } = data;
  if (sdp && (sdp.type === 'offer' || sdp.type === 'answer') && typeof sdp.sdp === 'string' && sdp.sdp.length <= 20000) {
    return { sdp: { type: sdp.type, sdp: sdp.sdp } };
  }
  if (candidate && typeof candidate.candidate === 'string' && candidate.candidate.length <= 1000) {
    return {
      candidate: {
        candidate: candidate.candidate,
        sdpMid: typeof candidate.sdpMid === 'string' ? candidate.sdpMid.slice(0, 16) : null,
        sdpMLineIndex: Number.isInteger(candidate.sdpMLineIndex) ? candidate.sdpMLineIndex : null
      }
    };
  }
  return null;
}

function acceptFriend(pair) {
  pair.friendReq = null;
  const [wa, wb] = pair.players;
  const a = clients.get(wa);
  const b = clients.get(wb);
  if (!a || !b) return;
  sendJson(wa, { type: 'friend_added', id: b.clientId, alias: b.alias, country: b.country, gender: b.gender });
  sendJson(wb, { type: 'friend_added', id: a.clientId, alias: a.alias, country: a.country, gender: a.gender });
}

wss.on('connection', (ws, req) => {
  const ip = getIp(req);
  const count = ipCounts.get(ip) || 0;
  if (count >= MAX_CONN_PER_IP) {
    ws.close(1008, 'Too many connections');
    return;
  }
  ipCounts.set(ip, count + 1);

  const state = {
    id: crypto.randomUUID(),
    clientId: '',
    ip,
    limits: {},
    pair: null,
    hello: false,
    friendIds: new Set(),
    directInvite: null,
    hidden: false,
    alias: 'مجهول',
    country: '',
    gender: '',
    avatar: '',
    interests: [],
    partner: null,
    searching: false,
    queuedAt: 0,
    blockedIds: new Set(),
    lastMsgTime: 0,
    msgCountWindow: 0,
    isAlive: true
  };

  state.clientId = state.id;
  clients.set(ws, state);

  sendJson(ws, {
    type: 'welcome',
    alias: state.alias,
    online: clients.size
  });
  broadcastStats();

  ws.on('pong', () => {
    state.isAlive = true;
  });

  ws.on('message', (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (!data || typeof data.type !== 'string') return;

    // Global flood protection (all events)
    if (!allow(state, 'all', 80, 10000)) return;

    switch (data.type) {
      case 'hello': {
        const secret = sanitizeClientId(data.clientId);
        setPublicId(ws, state, secret ? publicId(secret) : state.id);
        state.hello = Boolean(secret);
        sendJson(ws, { type: 'hello_ok', id: state.clientId });
        break;
      }

      case 'update_profile': {
        const profile = sanitizeProfile(data);
        state.alias = profile.alias;
        state.country = profile.country;
        state.gender = profile.gender;
        state.avatar = profile.avatar;
        sendJson(ws, { type: 'profile_updated', ...profile });

        if (state.partner && state.partner.readyState === WebSocket.OPEN) {
          sendJson(state.partner, {
            type: 'partner_profile_updated',
            partnerAlias: state.alias,
            partnerCountry: state.country,
            partnerGender: state.gender,
            partnerAvatar: state.avatar
          });
        }
        break;
      }

      case 'find_match': {
        if (isBanned(state.clientId)) {
          sendJson(ws, { type: 'system_notice', text: 'تم إيقاف مطابقتك مؤقتاً بسبب بلاغات متكررة.' });
          sendJson(ws, { type: 'search_cancelled' });
          return;
        }
        endPartnership(ws, 'skipped');
        removeFromQueue(ws);

        const profile = sanitizeProfile(data);
        state.alias = profile.alias;
        state.country = profile.country;
        state.gender = profile.gender;
        state.avatar = profile.avatar;
        state.interests = sanitizeInterests(data.interests);
        state.searching = true;
        state.queuedAt = Date.now();

        waitingQueue.push(ws);
        sendJson(ws, { type: 'searching', alias: state.alias });
        broadcastStats();

        if (!tryMatch(ws)) refreshPresence(ws);
        break;
      }

      case 'cancel_search': {
        state.searching = false;
        removeFromQueue(ws);
        sendJson(ws, { type: 'search_cancelled' });
        broadcastStats();
        refreshPresence(ws);
        break;
      }

      case 'message': {
        if (!state.partner || state.partner.readyState !== WebSocket.OPEN) return;
        const text = typeof data.text === 'string' ? data.text.trim() : '';
        const image = sanitizeImage(data.image);
        const audio = sanitizeAudio(data.audio);
        const duration = audio ? Math.max(0, Math.min(120, Math.round(Number(data.duration) || 0))) : 0;

        if (!text && !image && !audio) return;
        if (text.length > 1000) {
          sendJson(ws, { type: 'system_notice', text: 'الرسالة طويلة جداً (الحد 1000 حرف).' });
          return;
        }
        if (!allow(state, 'msg', 8, 10000) || (image && !allow(state, 'img', 4, 30000)) || (audio && !allow(state, 'voice', 6, 30000))) {
          sendJson(ws, { type: 'system_notice', text: 'مهلاً! ترسل الرسائل بسرعة كبيرة.' });
          return;
        }

        sendJson(state.partner, {
          type: 'message',
          id: sanitizeMsgId(data.id),
          reply: sanitizeReply(data.reply),
          text,
          image,
          audio,
          duration,
          timestamp: Date.now()
        });
        break;
      }

      case 'react': {
        if (!state.partner || state.partner.readyState !== WebSocket.OPEN) return;
        if (!allow(state, 'react', 30, 10000)) return;
        const id = sanitizeMsgId(data.id);
        const emoji = typeof data.emoji === 'string' ? data.emoji : '';
        if (!id || (emoji !== '' && !REACTION_SET.has(emoji))) return;
        sendJson(state.partner, { type: 'react', id, emoji });
        break;
      }

      case 'typing': {
        if (!state.partner || state.partner.readyState !== WebSocket.OPEN) return;
        if (!allow(state, 'typing', 20, 10000)) return;
        sendJson(state.partner, {
          type: 'typing',
          isTyping: Boolean(data.isTyping),
          kind: data.kind === 'recording' ? 'recording' : 'text'
        });
        break;
      }

      case 'icebreaker_request': {
        if (!state.partner || state.partner.readyState !== WebSocket.OPEN) return;
        if (!allow(state, 'icebreaker', 3, 15000)) return;
        const question = randomFrom(ICEBREAKERS);
        sendJson(ws, { type: 'icebreaker', text: question });
        sendJson(state.partner, { type: 'icebreaker', text: question });
        break;
      }

      /* ---- games: invite -> accept -> both open ---- */
      case 'game_invite': {
        const pair = state.pair;
        if (!pair || !state.partner || state.partner.readyState !== WebSocket.OPEN) return;
        if (!allow(state, 'ginv', GAME_INVITE_LIMIT, 30000)) return;
        if (!GAME_IDS.includes(data.game)) return;
        if (pair.game) {
          sendJson(ws, { type: 'system_notice', text: 'في لعبة شغالة بالفعل. اخرجوا منها الأول.' });
          return;
        }
        const game = { status: 'pending', type: data.game, players: [ws, state.partner], g: null, timers: new Set(), expire: null };
        game.expire = setTimeout(() => {
          if (pair.game === game && game.status === 'pending') {
            clearGame(pair);
            sendBoth(pair, { type: 'game_expired' });
          }
        }, 60000);
        pair.game = game;
        sendJson(ws, { type: 'game_pending', game: game.type });
        sendJson(state.partner, { type: 'game_invite', game: game.type });
        break;
      }

      case 'game_cancel': {
        const pair = state.pair;
        const game = pair && pair.game;
        if (!game || game.status !== 'pending' || game.players[0] !== ws) return;
        clearGame(pair);
        sendBoth(pair, { type: 'game_cancelled' });
        break;
      }

      case 'game_respond': {
        const pair = state.pair;
        const game = pair && pair.game;
        if (!game || game.status !== 'pending' || game.players[1] !== ws) return;
        if (!data.accept) {
          clearGame(pair);
          sendJson(game.players[0], { type: 'game_declined' });
          sendJson(ws, { type: 'game_cancelled' });
          return;
        }
        clearTimeout(game.expire);
        game.status = 'active';
        game.g = createGame(game.type, Date.now());
        game.players.forEach((w, slot) => {
          sendJson(w, { type: 'game_started', game: game.type, slot, view: viewGame(game.g, slot, Date.now()) });
        });
        scheduleGameDelays(pair);
        break;
      }

      case 'game_action': {
        const pair = state.pair;
        const game = pair && pair.game;
        if (!game || game.status !== 'active') return;
        if (!allow(state, 'gact', 80, 10000)) return;
        const slot = game.players.indexOf(ws);
        if (slot === -1) return;
        const changed = actGame(game.g, slot, sanitizeAction(data.a), Date.now());
        scheduleGameDelays(pair);
        const patch = game.g.patch;
        game.g.patch = null;
        if (changed && patch) sendJson(game.players[patch.to], { type: 'game_patch', game: game.type, patch: patch.data });
        else if (changed) broadcastGame(pair);
        break;
      }

      case 'game_exit': {
        const pair = state.pair;
        const game = pair && pair.game;
        if (!game) return;
        const wasPending = game.status === 'pending';
        const amInviter = game.players[0] === ws;
        clearGame(pair);
        if (wasPending && !amInviter) {
          sendJson(game.players[0], { type: 'game_declined' });
          sendJson(ws, { type: 'game_cancelled' });
        } else if (wasPending) {
          sendBoth(pair, { type: 'game_cancelled' });
        } else {
          sendJson(ws, { type: 'game_ended', by: 'me' });
          sendJson(state.partner, { type: 'game_ended', by: 'partner' });
        }
        break;
      }

      /* ---- friends ---- */
      case 'friends_sync': {
        if (!state.hello || !allow(state, 'fsync', 30, 60000)) return;
        const ids = Array.isArray(data.ids) ? data.ids : [];
        const before = state.friendIds;
        state.friendIds = new Set(ids.filter((x) => typeof x === 'string' && /^[a-f0-9]{32}$/.test(x)).slice(0, 200));
        // removed friends must get an update too
        refreshPresence(ws, [...before].filter((id) => !state.friendIds.has(id)));
        break;
      }

      case 'visibility': {
        if (!state.hello || !allow(state, 'vis', 30, 60000)) return;
        if (state.hidden === Boolean(data.hidden)) return;
        state.hidden = Boolean(data.hidden);
        refreshPresence(ws);
        break;
      }

      case 'friend_request': {
        const pair = state.pair;
        const pState = state.partner && clients.get(state.partner);
        if (!pair || !pState || !state.hello || !pState.hello) {
          sendJson(ws, { type: 'system_notice', text: 'تعذر إرسال طلب الصداقة الآن.' });
          return;
        }
        if (!allow(state, 'freq', 4, 60000)) return;
        if (state.friendIds.has(pState.clientId) && pState.friendIds.has(state.clientId)) {
          sendJson(ws, { type: 'system_notice', text: 'أنتم أصدقاء بالفعل.' });
          return;
        }
        if (pair.friendReq) {
          if (pair.friendReq.from === state.partner) {
            acceptFriend(pair); // both asked each other
          } else {
            sendJson(ws, { type: 'system_notice', text: 'طلبك مرسل بالفعل، استنى رد الطرف التاني.' });
          }
          return;
        }
        pair.friendReq = { from: ws };
        sendJson(ws, { type: 'friend_request_sent' });
        sendJson(state.partner, { type: 'friend_request_in', name: state.alias });
        break;
      }

      case 'friend_respond': {
        const pair = state.pair;
        if (!pair || !pair.friendReq || pair.friendReq.from !== state.partner) return;
        if (data.accept) {
          acceptFriend(pair);
        } else {
          sendJson(pair.friendReq.from, { type: 'friend_declined' });
          pair.friendReq = null;
        }
        break;
      }

      case 'friend_chat': {
        const unavailable = (reason) => sendJson(ws, { type: 'friend_chat_unavailable', reason });
        if (!state.hello || typeof data.id !== 'string') return unavailable('error');
        if (state.partner) return unavailable('self_busy');
        if (!allow(state, 'fchat', 8, 60000)) return unavailable('wait');
        const targets = mutualSockets(state, data.id);
        if (!targets.length) return unavailable('offline');
        const idle = targets.filter((w) => !clients.get(w).partner);
        if (!idle.length) return unavailable('busy');
        applyProfile(state, data.profile);

        // both invited each other: connect them right away
        const mine = idle.find((w) => clients.get(w).directInvite?.toId === state.clientId);
        if (mine) {
          pairUp(mine, ws, { friend: true });
          break;
        }
        cancelInvite(state);
        state.directInvite = { toId: data.id, at: Date.now() };
        for (const w of idle) sendJson(w, { type: 'friend_chat_invite', id: state.clientId, name: state.alias });
        sendJson(ws, { type: 'friend_chat_sent', id: data.id });
        break;
      }

      case 'friend_chat_cancel': {
        cancelInvite(state);
        break;
      }

      case 'friend_chat_respond': {
        if (!state.hello || typeof data.id !== 'string') return;
        // the invitation belongs to one specific tab of the inviter
        const inviterWs = mutualSockets(state, data.id).find((w) => clients.get(w).directInvite?.toId === state.clientId);
        const inviter = inviterWs && clients.get(inviterWs);
        if (!inviter || Date.now() - inviter.directInvite.at > 60000) {
          sendJson(ws, { type: 'friend_chat_unavailable', reason: 'expired' });
          return;
        }
        inviter.directInvite = null;
        // close the same invitation on my other tabs
        for (const w of socketsOf(state.clientId)) if (w !== ws) sendJson(w, { type: 'friend_chat_closed', id: data.id });
        if (!data.accept) {
          sendJson(inviterWs, { type: 'friend_chat_declined', name: state.alias });
          return;
        }
        if (state.partner || inviter.partner) {
          sendJson(ws, { type: 'friend_chat_unavailable', reason: 'busy' });
          sendJson(inviterWs, { type: 'friend_chat_unavailable', reason: 'busy' });
          return;
        }
        applyProfile(state, data.profile);
        pairUp(inviterWs, ws, { friend: true });
        break;
      }

      /* ---- voice calls: invite -> accept -> WebRTC signalling ---- */
      case 'call_invite': {
        const pair = state.pair;
        if (!pair || !state.partner || state.partner.readyState !== WebSocket.OPEN) return;
        if (pair.call) return; // already ringing (both pressed together)
        if (!allow(state, 'call', 6, 60000)) {
          sendJson(ws, { type: 'call_ended', reason: 'unavailable' });
          return;
        }
        const call = { from: ws, active: false, timer: null };
        call.timer = setTimeout(() => {
          if (pair.call !== call || call.active) return;
          pair.call = null;
          sendBoth(pair, { type: 'call_ended', reason: 'timeout' });
        }, CALL_RING_MS);
        pair.call = call;
        sendJson(ws, { type: 'call_ringing', config: iceConfig() });
        sendJson(state.partner, { type: 'call_incoming', config: iceConfig() });
        break;
      }

      case 'call_accept': {
        const call = state.pair && state.pair.call;
        if (!call || call.active || call.from === ws) return;
        clearTimeout(call.timer);
        call.active = true;
        sendJson(call.from, { type: 'call_accepted' });
        break;
      }

      case 'call_end': {
        const pair = state.pair;
        const call = pair && pair.call;
        if (!call) return;
        const reason = data.reason === 'failed' ? 'failed' : call.active ? 'ended' : call.from === ws ? 'cancelled' : 'rejected';
        clearCall(pair);
        sendJson(state.partner, { type: 'call_ended', reason });
        break;
      }

      case 'call_signal': {
        const call = state.pair && state.pair.call;
        if (!call || !call.active || !allow(state, 'csig', 60, 10000)) return;
        const signal = sanitizeSignal(data);
        if (signal) sendJson(state.partner, { type: 'call_signal', ...signal });
        break;
      }

      case 'next': {
        if (isBanned(state.clientId)) {
          sendJson(ws, { type: 'system_notice', text: 'تم إيقاف مطابقتك مؤقتاً بسبب بلاغات متكررة.' });
          sendJson(ws, { type: 'search_cancelled' });
          return;
        }
        endPartnership(ws, 'skipped');
        removeFromQueue(ws);

        state.searching = true;
        state.queuedAt = Date.now();
        waitingQueue.push(ws);
        sendJson(ws, { type: 'searching', alias: state.alias });
        broadcastStats();

        if (!tryMatch(ws)) refreshPresence(ws);
        break;
      }

      case 'disconnect_chat': {
        endPartnership(ws, 'left');
        state.searching = false;
        removeFromQueue(ws);
        sendJson(ws, { type: 'chat_ended' });
        broadcastStats();
        break;
      }

      case 'report': {
        if (state.partner) {
          const partnerState = clients.get(state.partner);
          if (partnerState) {
            state.blockedIds.add(partnerState.clientId);
            registerReport(partnerState.clientId, state.clientId);
          }
          endPartnership(ws, 'left');
        }
        state.searching = false;
        removeFromQueue(ws);
        sendJson(ws, { type: 'reported' });
        broadcastStats();
        break;
      }

      default:
        break;
    }
  });

  ws.on('close', () => {
    cancelInvite(state);
    endPartnership(ws, 'disconnected');
    removeFromQueue(ws);
    clients.delete(ws);
    const pubSet = byPublicId.get(state.clientId);
    if (pubSet) {
      pubSet.delete(ws);
      if (pubSet.size === 0) byPublicId.delete(state.clientId);
    }
    for (const id of state.friendIds) socketsOf(id).forEach(sendPresence);
    const n = (ipCounts.get(state.ip) || 1) - 1;
    if (n <= 0) ipCounts.delete(state.ip);
    else ipCounts.set(state.ip, n);
    broadcastStats();
  });

  ws.on('error', () => {
    // errors (e.g. oversized payload) are followed by close; nothing else to do
  });
});

// Heartbeat interval to clean stale sockets
const heartbeat = setInterval(() => {
  for (const [ws, state] of clients.entries()) {
    if (!state.isAlive) {
      ws.terminate(); // triggers the 'close' handler which does the cleanup
      continue;
    }
    state.isAlive = false;
    ws.ping();
  }
}, 30000);

wss.on('close', () => clearInterval(heartbeat));

// Drop expired report logs / bans so memory doesn't grow forever
setInterval(() => {
  const now = Date.now();
  for (const [id, ban] of tempBans) if (ban.until <= now) tempBans.delete(id);
  for (const [id, log] of reportLog) {
    for (const [rid, ts] of log) if (now - ts > REPORT_WINDOW_MS) log.delete(rid);
    if (log.size === 0) reportLog.delete(id);
  }
}, 10 * 60 * 1000).unref();

function shutdown() {
  clearInterval(heartbeat);
  for (const ws of clients.keys()) ws.close(1001, 'Server restarting');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, () => {
  console.log(`Ghareeben server running at http://localhost:${PORT}`);
});

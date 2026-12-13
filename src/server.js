/* PUBG YAYIN — yerel sunucu
   - http://127.0.0.1:4747/panel      kontrol paneli
   - http://127.0.0.1:4747/overlay/*  TikTok LIVE Studio "Link" kaynakları
   - ws://127.0.0.1:4747/ws          panel ve ekranlar için canlı bağlantı
   Electron olmadan da çalışır: `node src/server.js` */
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { WebSocketServer } = require("ws");
const { presets, defaultTasks } = require("./presets");
const tts = require("./tts");

const PORT = 4747;
const EFFECT_EVENTS = ["kill", "doubleKill", "tripleKill", "chicken", "follow", "giftSmall", "giftMid", "giftBig"];
const MEDIA_EXT = /\.(mp4|webm|mov|m4v|gif|png|jpe?g|webp|mp3|wav|ogg)$/i;
const WEB = path.join(__dirname, "..", "web");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".wav": "audio/wav", ".json": "application/json", ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".m4v": "video/mp4", ".gif": "image/gif", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ogg": "audio/ogg" };

const DEFAULTS = {
  tiktok: { username: "", eulerKey: "", autoReconnect: true },
  gemini: { key: "", voice: "Fenrir", style: "enerjik" },
  counter: { matchKills: 0, totalKills: 0, chickens: 0, matches: 0, chickenGoal: 3, title: "GÖLGE BİLAL" },
  wheel: { tasks: defaultTasks, minDiamonds: 10, chatCommand: true, commandCooldownSec: 90, voice: true },
  alerts: { gifts: true, follows: true, giftVoice: true, minVoiceDiamonds: 1, followVoice: false, showSeconds: 6 },
  vote: { seconds: 60, custom: "" },
  effects: {
    enabled: true, multiKillSec: 10, giftMid: 10, giftBig: 100,
    items: Object.fromEntries(EFFECT_EVENTS.map(e => [e, { file: "", chroma: false, volume: 80, position: "orta", size: 70 }]))
  },
  activeTask: null
};

function deepMerge(base, extra) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(extra || {})) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && base[k] && typeof base[k] === "object" && !Array.isArray(base[k]) ? deepMerge(base[k], v) : v;
  }
  return out;
}
const norm = s => String(s || "").toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").replace(/[^a-z0-9]+/g, " ").trim();
const pick = a => a[Math.floor(Math.random() * a.length)];

function createServer({ dataDir, port = PORT, log = console.log } = {}) {
  dataDir = dataDir || path.join(require("node:os").homedir(), ".pubg-yayin");
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, "ayarlar.json");
  const mediaDir = path.join(dataDir, "medya"); fs.mkdirSync(mediaDir, { recursive: true });
  let state = DEFAULTS;
  try { state = deepMerge(DEFAULTS, JSON.parse(fs.readFileSync(file, "utf8"))); } catch { }
  let saveTimer = null;
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => fs.writeFile(file, JSON.stringify(state, null, 2), () => { }), 300); };

  /* ---------- canlı (kaydedilmeyen) durum ---------- */
  let lastKillAt = 0, killStreak = 0;
  const live = { status: "bağlı değil", connected: false, roomId: null, viewers: 0, lastError: "", vote: null, spinning: false, wheelQueue: [], log: [] };
  let conn = null, wantConnected = false, reconnectTimer = null, lastCommandAt = 0;

  /* ---------- WebSocket yayın ---------- */
  const clients = new Set();
  const send = (ws, msg) => { try { ws.send(JSON.stringify(msg)); } catch { } };
  const broadcast = (msg, role) => { for (const c of clients) if (!role || c.role === role) send(c, msg); };
  const publicState = () => ({
    counter: state.counter, wheel: { tasks: state.wheel.tasks, minDiamonds: state.wheel.minDiamonds, chatCommand: state.wheel.chatCommand, commandCooldownSec: state.wheel.commandCooldownSec, voice: state.wheel.voice },
    alerts: state.alerts, effects: state.effects, effectEvents: EFFECT_EVENTS, activeTask: state.activeTask, vote: live.vote && voteView(),
    tiktok: { username: state.tiktok.username, autoReconnect: state.tiktok.autoReconnect, hasEulerKey: !!state.tiktok.eulerKey },
    gemini: { hasKey: !!state.gemini.key, voice: state.gemini.voice, style: state.gemini.style },
    voteSettings: state.vote, presets: Object.fromEntries(Object.entries(presets).map(([k, v]) => [k, { name: v.name, options: v.options }])),
    live: { status: live.status, connected: live.connected, viewers: live.viewers, lastError: live.lastError, spinning: live.spinning, wheelQueue: live.wheelQueue.length }
  });
  let stateTimer = null;
  const pushState = () => { clearTimeout(stateTimer); stateTimer = setTimeout(() => broadcast({ type: "state", state: publicState() }), 60); };
  const addLog = (text, kind = "info") => { const e = { t: Date.now(), text, kind }; live.log.push(e); if (live.log.length > 200) live.log.shift(); broadcast({ type: "log", entry: e }, "panel"); log(`[${kind}] ${text}`); };

  /* ---------- seslendirme (Gemini; anahtar yoksa paneldeki Windows sesi) ---------- */
  const speechQueue = []; let speaking = false;
  function say(text) {
    if (!text) return;
    if (speechQueue.length >= 4) speechQueue.shift(); // hediye yağmurunda sıra uzamasın
    speechQueue.push(text); runSpeech();
  }
  async function runSpeech() {
    if (speaking || !speechQueue.length) return;
    speaking = true; const text = speechQueue.shift();
    try {
      if (state.gemini.key) {
        const wav = await tts.speak(state.gemini.key, text, state.gemini.voice, state.gemini.style);
        broadcast({ type: "speak", text, wav: wav.toString("base64") }, "panel");
        await new Promise(r => setTimeout(r, tts.wavSeconds(wav) * 1000 + 250));
      } else {
        broadcast({ type: "speak", text }, "panel");
        await new Promise(r => setTimeout(r, Math.min(9000, 900 + text.length * 70)));
      }
    } catch (e) {
      addLog("Ses üretilemedi: " + e.message, "warn");
      broadcast({ type: "speak", text }, "panel"); // yedek: Windows sesi
    }
    speaking = false; runSpeech();
  }

  /* ---------- uyarılar ---------- */
  const giftLines = ["{user}, {count} {gift} için sağ ol kardeşim!", "{user} {gift} yolladı, bu maç chicken senin için!", "Teşekkürler {user}! {gift} geldi, çember bizim!", "{user}, eksik olma! {count} {gift}!"];
  const followLines = ["{user} aramıza katıldı, hoş geldin!", "Takip için sağ ol {user}!"];
  const fill = (tpl, v) => tpl.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");
  function effect(event, extra = {}) {
    if (!state.effects.enabled || !EFFECT_EVENTS.includes(event)) return;
    const item = state.effects.items[event] || {};
    broadcast({ type: "effect", event, ...item, src: item.file ? "/medya/" + encodeURIComponent(item.file) : "", ...extra });
  }
  function onGift({ user, gift, count, diamonds, image }) {
    addLog(`🎁 ${user}: ${count}× ${gift} (${diamonds} elmas)`, "gift");
    if (state.alerts.gifts) broadcast({ type: "alert", kind: "gift", user, gift, count, diamonds, image, seconds: state.alerts.showSeconds });
    effect(diamonds >= state.effects.giftBig ? "giftBig" : diamonds >= state.effects.giftMid ? "giftMid" : "giftSmall", { user, gift, count });
    if (state.alerts.giftVoice && diamonds >= state.alerts.minVoiceDiamonds) say(fill(pick(giftLines), { user, gift, count }));
    if (state.wheel.minDiamonds > 0 && diamonds >= state.wheel.minDiamonds) queueSpin(user, `${count}× ${gift}`);
  }
  function onFollow(user) {
    addLog(`➕ ${user} takip etti`, "follow");
    if (state.alerts.follows) broadcast({ type: "alert", kind: "follow", user, seconds: state.alerts.showSeconds });
    effect("follow", { user });
    if (state.alerts.followVoice) say(fill(pick(followLines), { user }));
  }

  /* ---------- çark ---------- */
  function queueSpin(by, reason) {
    if (!state.wheel.tasks.length) return;
    live.wheelQueue.push({ by, reason }); pushState(); runWheel();
  }
  function runWheel() {
    if (live.spinning || !live.wheelQueue.length) return;
    const { by, reason } = live.wheelQueue.shift();
    const tasks = state.wheel.tasks; const index = Math.floor(Math.random() * tasks.length);
    live.spinning = true; pushState();
    addLog(`🎡 Çark dönüyor (${by}${reason ? " · " + reason : ""})`, "wheel");
    broadcast({ type: "spin", tasks, index, by, ms: 6000 });
    setTimeout(() => {
      state.activeTask = { text: tasks[index], by, at: Date.now() }; save();
      live.spinning = false; pushState();
      addLog(`🎯 Görev: ${tasks[index]}`, "wheel");
      if (state.wheel.voice) say(`${by} çarkı çevirdi. Görev: ${tasks[index]}`);
      setTimeout(runWheel, 2500);
    }, 6400);
  }

  /* ---------- oylama ---------- */
  function voteView() {
    const v = live.vote; if (!v) return null;
    const total = v.counts.reduce((a, b) => a + b, 0);
    return { title: v.title, options: v.options, counts: v.counts, total, endsAt: v.endsAt, done: v.done, winner: v.winner };
  }
  let voteTick = null, voteTimer = null;
  function startVote(presetKey, seconds) {
    let title, options;
    if (presetKey === "custom") { title = "İzleyici oylaması"; options = String(state.vote.custom || "").split("\n").map(s => s.trim()).filter(Boolean).slice(0, 9); }
    else { const p = presets[presetKey]; if (!p) return; title = p.name; options = p.options.slice(0, 9); }
    if (options.length < 2) { addLog("Oylama için en az 2 seçenek gerekli", "warn"); return; }
    clearTimeout(voteTimer);
    seconds = Math.max(10, Math.min(600, +seconds || state.vote.seconds));
    live.vote = { title, options, counts: options.map(() => 0), voters: new Map(), endsAt: Date.now() + seconds * 1000, done: false, winner: null };
    addLog(`🗳️ Oylama başladı: ${title} (${seconds} sn)`, "vote");
    say(`Oylama başladı! ${title}. Sohbete numarayı yazın.`);
    voteTimer = setTimeout(endVote, seconds * 1000); pushState();
  }
  function castVote(user, comment) {
    const v = live.vote; if (!v || v.done) return false;
    const c = norm(comment); let idx = -1;
    const m = c.match(/^(\d{1,2})$/); if (m) idx = +m[1] - 1;
    if (idx < 0) idx = v.options.findIndex(o => norm(o) === c || (c.length >= 4 && norm(o).startsWith(c)));
    if (idx < 0 || idx >= v.options.length) return false;
    const prev = v.voters.get(user); if (prev === idx) return true;
    if (prev != null) v.counts[prev]--;
    v.voters.set(user, idx); v.counts[idx]++;
    clearTimeout(voteTick); voteTick = setTimeout(pushState, 250);
    return true;
  }
  function endVote() {
    const v = live.vote; if (!v || v.done) return;
    clearTimeout(voteTimer); v.done = true;
    const max = Math.max(...v.counts);
    const winners = v.options.filter((_, i) => v.counts[i] === max);
    v.winner = max > 0 ? pick(winners) : null;
    addLog(v.winner ? `🏆 Oylama bitti: ${v.winner} (${max} oy)` : "Oylama bitti, oy gelmedi", "vote");
    if (v.winner) say(`İzleyiciler karar verdi: ${v.winner}!`);
    pushState();
    setTimeout(() => { if (live.vote === v) { live.vote = null; pushState(); } }, 15000);
  }

  /* ---------- sohbet ---------- */
  function onChat(user, comment) {
    if (castVote(user, comment)) return;
    const c = norm(comment);
    if (state.wheel.chatCommand && (c === "cark" || c === "!cark")) {
      const wait = state.wheel.commandCooldownSec * 1000 - (Date.now() - lastCommandAt);
      if (wait > 0) return;
      lastCommandAt = Date.now(); queueSpin(user, "!çark komutu");
    }
  }

  /* ---------- TikTok bağlantısı ---------- */
  async function connect() {
    const username = String(state.tiktok.username || "").trim().replace(/^@/, "").replace(/^.*tiktok\.com\/@/, "").replace(/\/.*$/, "");
    if (!username) { live.status = "kullanıcı adı yok"; pushState(); return; }
    wantConnected = true; clearTimeout(reconnectTimer);
    await disconnect(true);
    live.status = "bağlanıyor…"; live.lastError = ""; pushState();
    try {
      const { TikTokLiveConnection, WebcastEvent, ControlEvent } = await import("tiktok-live-connector");
      const opts = { enableExtendedGiftInfo: true, processInitialData: false };
      if (state.tiktok.eulerKey) opts.apiKey = state.tiktok.eulerKey;
      const c = new TikTokLiveConnection(username, opts); conn = c;
      c.on(WebcastEvent.CHAT, d => onChat(d.user?.nickname || d.user?.uniqueId || "izleyici", d.comment || ""));
      c.on(WebcastEvent.GIFT, d => {
        const det = d.giftDetails || {}, ext = d.extendedGiftInfo || {};
        const streak = (det.giftType ?? ext.type) === 1;
        if (streak && !d.repeatEnd) return; // kombo bitmeden sayma
        const count = Math.max(1, d.repeatCount || 1);
        const each = det.diamondCount ?? ext.diamond_count ?? 0;
        const image = ext.image?.url_list?.[0] || det.icon?.urlList?.[0] || det.image?.urlList?.[0] || "";
        onGift({ user: d.user?.nickname || d.user?.uniqueId || "izleyici", gift: det.giftName || ext.name || "hediye", count, diamonds: each * count, image });
      });
      c.on(WebcastEvent.FOLLOW, d => onFollow(d.user?.nickname || d.user?.uniqueId || "izleyici"));
      c.on(WebcastEvent.ROOM_USER, d => { live.viewers = d.viewerCount || live.viewers; pushState(); });
      c.on(WebcastEvent.STREAM_END, () => { addLog("Yayın bitti", "warn"); wantConnected = false; disconnect(); });
      c.on(ControlEvent.DISCONNECTED, () => {
        if (conn !== c) return;
        live.connected = false; live.status = "bağlantı koptu"; pushState();
        if (wantConnected && state.tiktok.autoReconnect) { live.status = "yeniden bağlanılacak (15 sn)"; pushState(); reconnectTimer = setTimeout(connect, 15000); }
      });
      c.on(ControlEvent.ERROR, e => { live.lastError = String(e?.info || e?.message || e).slice(0, 200); pushState(); });
      const st = await c.connect();
      live.connected = true; live.roomId = st.roomId; live.status = `bağlı · @${username}`;
      addLog(`✅ TikTok canlı yayınına bağlandı (@${username})`, "ok"); pushState();
    } catch (e) {
      live.connected = false;
      const msg = String(e?.message || e);
      live.lastError = /offline|UserOffline|not.*live/i.test(e?.name + msg) ? "Yayın şu an açık değil. Önce LIVE Studio'dan yayını başlat." : msg.slice(0, 200);
      live.status = "bağlanamadı"; addLog("Bağlanamadı: " + live.lastError, "warn");
      if (wantConnected && state.tiktok.autoReconnect && !/kullanıcı/.test(live.lastError)) { live.status = "bağlanamadı · 30 sn sonra tekrar"; reconnectTimer = setTimeout(connect, 30000); }
      pushState();
    }
  }
  async function disconnect(keepWant) {
    if (!keepWant) { wantConnected = false; clearTimeout(reconnectTimer); }
    const c = conn; conn = null;
    if (c) { try { await c.disconnect(); } catch { } }
    if (!keepWant) { live.connected = false; live.status = "bağlı değil"; pushState(); }
  }

  /* ---------- panelden gelen komutlar ---------- */
  function command(m) {
    const ct = state.counter;
    switch (m.cmd) {
      case "kill": {
        const d = m.delta || 1;
        ct.matchKills = Math.max(0, ct.matchKills + d); ct.totalKills = Math.max(0, ct.totalKills + d);
        if (d > 0) {
          const now = Date.now();
          killStreak = now - lastKillAt <= state.effects.multiKillSec * 1000 ? killStreak + 1 : 1; lastKillAt = now;
          effect(killStreak >= 3 ? "tripleKill" : killStreak === 2 ? "doubleKill" : "kill", { streak: killStreak, kills: ct.matchKills });
        }
        break;
      }
      case "chicken": ct.chickens = Math.max(0, ct.chickens + (m.delta || 1)); if ((m.delta || 1) > 0) { say("Winner winner chicken dinner! Chicken bizim, teşekkürler herkese!"); broadcast({ type: "alert", kind: "chicken", seconds: 7 }); effect("chicken"); } break;
      case "newMatch": ct.matches++; ct.matchKills = 0; state.activeTask = null; break;
      case "resetDay": Object.assign(ct, { matchKills: 0, totalKills: 0, chickens: 0, matches: 0 }); state.activeTask = null; break;
      case "counterSettings": if (m.title != null) ct.title = String(m.title).slice(0, 40); if (m.chickenGoal != null) ct.chickenGoal = Math.max(1, +m.chickenGoal || 1); break;
      case "spin": queueSpin(m.by || "Yayıncı", "panel"); return;
      case "clearTask": state.activeTask = null; break;
      case "wheelSettings": {
        if (Array.isArray(m.tasks)) state.wheel.tasks = m.tasks.map(s => String(s).trim()).filter(Boolean).slice(0, 16);
        for (const k of ["minDiamonds", "commandCooldownSec"]) if (m[k] != null) state.wheel[k] = Math.max(0, +m[k] || 0);
        for (const k of ["chatCommand", "voice"]) if (m[k] != null) state.wheel[k] = !!m[k];
        break;
      }
      case "alertSettings": for (const k of Object.keys(DEFAULTS.alerts)) if (m[k] != null) state.alerts[k] = typeof DEFAULTS.alerts[k] === "boolean" ? !!m[k] : Math.max(0, +m[k] || 0); break;
      case "tiktokSettings":
        if (m.username != null) state.tiktok.username = String(m.username).trim();
        if (m.eulerKey != null) state.tiktok.eulerKey = String(m.eulerKey).trim();
        if (m.autoReconnect != null) state.tiktok.autoReconnect = !!m.autoReconnect;
        break;
      case "geminiSettings":
        if (m.key != null) state.gemini.key = String(m.key).replace(/\s+/g, "");
        if (m.voice) state.gemini.voice = String(m.voice);
        if (m.style) state.gemini.style = String(m.style);
        tts.reset(); break;
      case "voteSettings": if (m.custom != null) state.vote.custom = String(m.custom).slice(0, 600); if (m.seconds != null) state.vote.seconds = Math.max(10, Math.min(600, +m.seconds || 60)); break;
      case "effectSettings": {
        const e = state.effects;
        if (m.enabled != null) e.enabled = !!m.enabled;
        for (const k of ["multiKillSec", "giftMid", "giftBig"]) if (m[k] != null) e[k] = Math.max(1, +m[k] || 1);
        if (m.event && e.items[m.event]) {
          const it = e.items[m.event];
          if (m.chroma != null) it.chroma = !!m.chroma;
          if (m.volume != null) it.volume = Math.max(0, Math.min(100, +m.volume || 0));
          if (m.size != null) it.size = Math.max(20, Math.min(100, +m.size || 70));
          if (["ust", "orta", "alt", "tam"].includes(m.position)) it.position = m.position;
          if (m.clear) { if (it.file && !Object.values(e.items).some(x => x !== it && x.file === it.file)) fs.rm(path.join(mediaDir, it.file), () => { }); it.file = ""; }
        }
        break;
      }
      case "testEffect": effect(m.event, { user: "Test İzleyici", gift: "Gül", count: 1, streak: 1 }); return;
      case "connect": save(); connect(); return;
      case "disconnect": disconnect(); return;
      case "startVote": startVote(m.preset, m.seconds); return;
      case "endVote": endVote(); return;
      case "sayTest": say(m.text || "Merhaba! PUBG yayınına hoş geldiniz, bu maç chicken bizim!"); return;
      case "simGift": onGift({ user: m.user || "Test İzleyici", gift: m.gift || "Gül", count: m.count || 1, diamonds: m.diamonds ?? 1, image: "" }); return;
      case "simFollow": onFollow(m.user || "Test İzleyici"); return;
      case "simChat": onChat(m.user || "Test İzleyici", m.comment || ""); return;
      default: return;
    }
    save(); pushState();
  }

  /* ---------- HTTP ---------- */
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x"); let p = u.pathname;
    if (p === "/" || p === "/panel") p = "/panel.html";
    else if (/^\/overlay\/[\w-]+$/.test(p)) p = p + ".html";
    else if (p === "/api/medya" && req.method === "POST") return upload(req, res, u);
    else if (p.startsWith("/medya/")) {
      const name = path.basename(decodeURIComponent(p.slice(7))), f = path.join(mediaDir, name);
      return fs.stat(f, (err, st) => {
        if (err || !MEDIA_EXT.test(name)) { res.writeHead(404); return res.end(); }
        const type = TYPES[path.extname(name).toLowerCase()] || "application/octet-stream", range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
        if (range) {
          const start = range[1] ? +range[1] : 0, end = range[2] ? Math.min(+range[2], st.size - 1) : st.size - 1;
          res.writeHead(206, { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${st.size}`, "Content-Length": end - start + 1 });
          return fs.createReadStream(f, { start, end }).pipe(res);
        }
        res.writeHead(200, { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": st.size }); fs.createReadStream(f).pipe(res);
      });
    }
    else if (p === "/api/state") { res.writeHead(200, { "Content-Type": TYPES[".json"] }); return res.end(JSON.stringify(publicState())); }
    const f = path.normalize(path.join(WEB, p));
    if (!f.startsWith(WEB)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (err, buf) => {
      if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("Bulunamadı"); }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" }); res.end(buf);
    });
  });
  function upload(req, res, u) {
    const event = u.searchParams.get("event"), orig = path.basename(u.searchParams.get("name") || "");
    const fail = (code, msg) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify({ ok: false, error: msg })); };
    if (!state.effects.items[event]) return fail(400, "Geçersiz olay");
    if (!MEDIA_EXT.test(orig)) return fail(400, "Desteklenen dosyalar: mp4, webm, mov, gif, png, jpg, webp, mp3, wav, ogg");
    const name = `${event}-${Date.now()}${path.extname(orig).toLowerCase()}`, f = path.join(mediaDir, name);
    let size = 0; const out = fs.createWriteStream(f);
    req.on("data", c => { size += c.length; if (size > 300 * 1024 * 1024) { req.destroy(); out.destroy(); fs.rm(f, () => { }); fail(413, "Dosya 300 MB'tan büyük"); } });
    req.pipe(out);
    out.on("finish", () => {
      const it = state.effects.items[event], old = it.file;
      it.file = name;
      if (old && !Object.values(state.effects.items).some(x => x.file === old)) fs.rm(path.join(mediaDir, old), () => { });
      addLog(`🎬 ${event} efekti için dosya yüklendi: ${orig}`, "ok"); save(); pushState();
      res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ ok: true, file: name }));
    });
  }
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws, req) => {
    ws.role = new URL(req.url, "http://x").searchParams.get("role") || "overlay";
    clients.add(ws);
    send(ws, { type: "state", state: publicState() });
    if (ws.role === "panel") send(ws, { type: "logs", entries: live.log });
    ws.on("message", buf => { if (ws.role !== "panel") return; try { command(JSON.parse(buf)); } catch (e) { addLog("Komut hatası: " + e.message, "warn"); } });
    ws.on("close", () => clients.delete(ws));
  });

  return {
    command, publicState,
    listen: () => new Promise((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", () => { addLog(`Sunucu hazır: http://127.0.0.1:${server.address().port}`); resolve(server.address().port); }); }),
    close: async () => { await disconnect(); clearTimeout(saveTimer); fs.writeFileSync(file, JSON.stringify(state, null, 2)); wss.close(); server.close(); }
  };
}

module.exports = { createServer, PORT, norm };

if (require.main === module) {
  const s = createServer({ dataDir: process.env.PUBG_YAYIN_DATA });
  s.listen().catch(e => { console.error(e.message); process.exit(1); });
}

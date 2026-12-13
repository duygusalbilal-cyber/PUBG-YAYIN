(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  let ws = null, state = null, filled = false;
  const send = m => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));

  /* ---------- ses çalma (yayına masaüstü sesiyle geçer) ---------- */
  const audioQ = []; let playing = false;
  function playNext() {
    if (playing || !audioQ.length) return; playing = true; const m = audioQ.shift();
    const done = () => { playing = false; playNext(); };
    if (m.wav) { const a = new Audio("data:audio/wav;base64," + m.wav); a.onended = done; a.onerror = done; a.play().catch(done); return; }
    if (!("speechSynthesis" in window)) return done();
    const u = new SpeechSynthesisUtterance(m.text); u.lang = "tr-TR"; u.rate = 1.05;
    const v = speechSynthesis.getVoices().find(v => /^tr/i.test(v.lang)); if (v) u.voice = v;
    u.onend = done; u.onerror = done; speechSynthesis.speak(u);
  }

  function addLog(e) {
    const d = document.createElement("div"); d.className = e.kind;
    d.textContent = new Date(e.t).toLocaleTimeString("tr-TR") + "  " + e.text;
    const box = $("#log"); box.prepend(d); while (box.children.length > 200) box.lastChild.remove();
  }

  function render(s) {
    state = s;
    const L = s.live;
    $("#pill").textContent = L.status; $("#pill").className = "pill " + (L.connected ? "ok" : /bağlanıyor|yeniden/.test(L.status) ? "warn" : "");
    $("#viewers").textContent = L.viewers ? `👁 ${L.viewers} izleyici` : "";
    $("#connErr").textContent = L.lastError || "";
    const c = s.counter;
    $("#nKill").textContent = c.matchKills; $("#nTotal").textContent = c.totalKills; $("#nChicken").textContent = c.chickens; $("#nMatch").textContent = c.matches;
    $("#wheelInfo").textContent = L.spinning ? "Çark dönüyor…" : L.wheelQueue ? `Sırada ${L.wheelQueue} çevirme var` : "";
    const t = s.activeTask; $("#task").classList.toggle("hidden", !t);
    if (t) $("#task").innerHTML = `<span>🎯 ${esc(t.text)} <small style="font-weight:400">· ${esc(t.by)}</small></span><button id="clearTask">Görevi kaldır</button>`;
    $("#keyState").textContent = s.gemini.hasKey ? "✓ Anahtar kayıtlı" : "Anahtar yok (Windows sesi kullanılır)";
    const v = s.vote;
    $("#voteLive").innerHTML = v ? `<div class="hint">${esc(v.title)} · ${v.total} oy ${v.done ? "· bitti" : ""}</div>` + v.options.map((o, i) => `<div class="vrow ${v.done && v.winner === o ? "win" : ""}"><span>${i + 1}. ${esc(o)}</span><b>${v.counts[i]}</b></div>`).join("") : "";
    if (!filled) fill(s);
  }

  function fill(s) {
    filled = true;
    $("#username").value = s.tiktok.username || ""; $("#autoReconnect").checked = s.tiktok.autoReconnect;
    $("#title").value = s.counter.title; $("#chickenGoal").value = s.counter.chickenGoal;
    $("#tasks").value = s.wheel.tasks.join("\n"); $("#minDiamonds").value = s.wheel.minDiamonds;
    $("#chatCommand").checked = s.wheel.chatCommand; $("#commandCooldownSec").value = s.wheel.commandCooldownSec; $("#wheelVoice").checked = s.wheel.voice;
    $("#voice").value = s.gemini.voice; $("#style").value = s.gemini.style;
    for (const k of ["gifts", "giftVoice", "follows", "followVoice"]) $("#" + k).checked = s.alerts[k];
    $("#minVoiceDiamonds").value = s.alerts.minVoiceDiamonds; $("#showSeconds").value = s.alerts.showSeconds;
    $("#voteSeconds").value = s.voteSettings.seconds; $("#custom").value = s.voteSettings.custom || "";
    $("#preset").innerHTML = Object.entries(s.presets).map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join("") + `<option value="custom">Kendi seçeneklerim</option>`;
    $("#customWrap").classList.toggle("hidden", $("#preset").value !== "custom");
    const base = location.origin;
    const links = [["Hepsi bir arada", "/overlay/hepsi", "1080 × 1920"], ["Kill / Chicken sayacı", "/overlay/counter", "420 × 260"], ["Hediye uyarıları", "/overlay/alerts", "600 × 220"], ["Görev çarkı", "/overlay/wheel", "600 × 700"], ["Oylama", "/overlay/vote", "520 × 560"]];
    $("#links").innerHTML = links.map(([n, p, sz]) => `<div class="link"><b>${n}</b><code>${base}${p}</code><small>${sz}</small><button data-copy="${base}${p}">Kopyala</button></div>`).join("");
  }

  /* ---------- olaylar ---------- */
  let deb = {};
  const later = (key, fn) => { clearTimeout(deb[key]); deb[key] = setTimeout(fn, 400); };
  document.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.cmd) send({ cmd: b.dataset.cmd, delta: +b.dataset.delta || undefined });
    if (b.dataset.copy) { navigator.clipboard.writeText(b.dataset.copy).then(() => { b.textContent = "Kopyalandı ✓"; setTimeout(() => b.textContent = "Kopyala", 1500); }); }
    if (b.dataset.sim === "gift") send({ cmd: "simGift", user: "Ayşe", gift: "Gül", count: 5, diamonds: 5 });
    if (b.dataset.sim === "big") send({ cmd: "simGift", user: "Mehmet", gift: "Aslan", count: 1, diamonds: 29999 });
    if (b.dataset.sim === "follow") send({ cmd: "simFollow", user: "Yeni İzleyici" });
    if (b.dataset.sim === "vote") { const n = state?.vote?.options?.length || 3; send({ cmd: "simChat", user: "test" + Math.random().toString(36).slice(2, 6), comment: String(1 + Math.floor(Math.random() * n)) }); }
    switch (b.id) {
      case "connect": send({ cmd: "tiktokSettings", username: $("#username").value, autoReconnect: $("#autoReconnect").checked }); send({ cmd: "connect" }); break;
      case "disconnect": send({ cmd: "disconnect" }); break;
      case "saveEuler": send({ cmd: "tiktokSettings", eulerKey: $("#eulerKey").value }); $("#eulerKey").value = ""; break;
      case "resetDay": if (confirm("Bugünkü kill, chicken ve maç sayıları sıfırlansın mı?")) send({ cmd: "resetDay" }); break;
      case "spin": send({ cmd: "spin", by: "Yayıncı" }); break;
      case "clearTask": send({ cmd: "clearTask" }); break;
      case "startVote": send({ cmd: "voteSettings", custom: $("#custom").value, seconds: $("#voteSeconds").value }); send({ cmd: "startVote", preset: $("#preset").value, seconds: $("#voteSeconds").value }); break;
      case "endVote": send({ cmd: "endVote" }); break;
      case "saveKey": send({ cmd: "geminiSettings", key: $("#geminiKey").value }); $("#geminiKey").value = ""; break;
      case "sayTest": send({ cmd: "geminiSettings", voice: $("#voice").value, style: $("#style").value }); send({ cmd: "sayTest" }); break;
    }
  });
  document.addEventListener("input", e => {
    const id = e.target.id;
    if (["title", "chickenGoal"].includes(id)) later("c", () => send({ cmd: "counterSettings", title: $("#title").value, chickenGoal: $("#chickenGoal").value }));
    if (["tasks", "minDiamonds", "commandCooldownSec"].includes(id)) later("w", () => send({ cmd: "wheelSettings", tasks: $("#tasks").value.split("\n"), minDiamonds: $("#minDiamonds").value, commandCooldownSec: $("#commandCooldownSec").value }));
    if (["minVoiceDiamonds", "showSeconds"].includes(id)) later("a", () => send({ cmd: "alertSettings", minVoiceDiamonds: $("#minVoiceDiamonds").value, showSeconds: $("#showSeconds").value }));
    if (["custom", "voteSeconds"].includes(id)) later("v", () => send({ cmd: "voteSettings", custom: $("#custom").value, seconds: $("#voteSeconds").value }));
  });
  document.addEventListener("change", e => {
    const id = e.target.id;
    if (["chatCommand", "wheelVoice"].includes(id)) send({ cmd: "wheelSettings", chatCommand: $("#chatCommand").checked, voice: $("#wheelVoice").checked });
    if (["gifts", "giftVoice", "follows", "followVoice"].includes(id)) send({ cmd: "alertSettings", [id]: e.target.checked });
    if (["voice", "style"].includes(id)) send({ cmd: "geminiSettings", voice: $("#voice").value, style: $("#style").value });
    if (id === "autoReconnect") send({ cmd: "tiktokSettings", autoReconnect: e.target.checked });
    if (id === "preset") $("#customWrap").classList.toggle("hidden", e.target.value !== "custom");
  });

  function connect() {
    ws = new WebSocket(`ws://${location.host}/ws?role=panel`);
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.type === "state") render(m.state);
      else if (m.type === "log") addLog(m.entry);
      else if (m.type === "logs") { $("#log").innerHTML = ""; m.entries.forEach(addLog); }
      else if (m.type === "speak") { audioQ.push(m); playNext(); }
    };
    ws.onclose = () => { $("#pill").textContent = "uygulama sunucusu kapalı"; $("#pill").className = "pill"; setTimeout(connect, 1500); };
  }
  if ("speechSynthesis" in window) speechSynthesis.getVoices();
  connect();
})();

/* Ekran bileşenleri: sayaç, uyarılar, çark, oylama.
   Sayfadaki <div data-widget="..."> öğelerine yerleşir. */
(() => {
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const handlers = [];
  const on = fn => handlers.push(fn);
  let lastState = null;

  function connect() {
    const ws = new WebSocket(`ws://${location.host}/ws?role=overlay`);
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.type === "state") lastState = m.state; handlers.forEach(h => h(m)); };
    ws.onclose = () => setTimeout(connect, 2000);
  }

  /* ---------- sayaç + aktif görev ---------- */
  function counter(el) {
    el.classList.add("box", "counter");
    el.innerHTML = `<div class="title"><span class="t"></span><span class="m"></span></div>
      <div class="stats"><div class="stat kill"><b class="k">0</b><span>KILL</span></div><div class="stat"><b class="tk">0</b><span>TOPLAM</span></div><div class="stat"><b class="c">0</b><span>CHICKEN</span></div><div class="stat"><b class="mt">0</b><span>MAÇ</span></div></div>
      <div class="goal"><i></i></div><div class="goaltxt"></div><div class="task hidden"></div>`;
    const q = s => el.querySelector(s); const prev = {};
    const set = (sel, v) => { const n = q(sel); if (prev[sel] !== v) { n.textContent = v; if (prev[sel] != null) { n.classList.remove("pop"); void n.offsetWidth; n.classList.add("pop"); } prev[sel] = v; } };
    on(m => {
      if (m.type !== "state") return; const c = m.state.counter;
      q(".t").textContent = c.title || "PUBG MOBILE"; q(".m").textContent = m.state.live.viewers ? `👁 ${m.state.live.viewers}` : "";
      set(".k", c.matchKills); set(".tk", c.totalKills); set(".c", c.chickens); set(".mt", c.matches);
      q(".goal i").style.width = Math.min(100, c.chickens / Math.max(1, c.chickenGoal) * 100) + "%";
      q(".goaltxt").textContent = `GÜNLÜK HEDEF: ${c.chickens}/${c.chickenGoal} CHICKEN`;
      const t = m.state.activeTask, box = q(".task");
      box.classList.toggle("hidden", !t);
      if (t) box.innerHTML = `🎯 <div>${esc(t.text)}<small>Görevi veren: ${esc(t.by)}</small></div>`;
    });
  }

  /* ---------- uyarılar ---------- */
  function alerts(el) {
    el.classList.add("alerts"); const queue = []; let busy = false;
    function next() {
      if (busy || !queue.length) return; busy = true; const a = queue.shift();
      const card = document.createElement("div");
      let ico, kind, who, what;
      if (a.kind === "gift") { ico = a.image ? `<img src="${esc(a.image)}" alt="">` : "🎁"; kind = "HEDİYE"; who = a.user; what = `${a.count}× ${a.gift}`; }
      else if (a.kind === "follow") { ico = "🪂"; kind = "YENİ TAKİPÇİ"; who = a.user; what = "Takibe aldı, hoş geldin!"; }
      else { ico = "🍗"; kind = "WINNER WINNER"; who = "CHICKEN DINNER!"; what = "Tebrikler ekip!"; }
      card.className = "box alert" + (a.kind === "chicken" ? " chicken" : "");
      card.innerHTML = `<div class="ico">${ico}</div><div><div class="kind">${kind}</div><div class="who">${esc(who)}</div><div class="what">${esc(what)}</div></div>`;
      el.innerHTML = ""; el.appendChild(card);
      setTimeout(() => { card.classList.add("out"); setTimeout(() => { card.remove(); busy = false; next(); }, 450); }, (a.seconds || 6) * 1000);
    }
    on(m => { if (m.type === "alert") { if (queue.length > 8) queue.shift(); queue.push(m); next(); } });
  }

  /* ---------- çark ---------- */
  function wheel(el) {
    el.classList.add("wheel", "idle");
    el.innerHTML = `<div class="head">GÖREV ÇARKI<small class="by"></small></div><div class="disc"><canvas width="1080" height="1080"></canvas><div class="pin"></div></div><div class="box result"><span>GÖREV</span><div class="rt"></div></div>`;
    const cv = el.querySelector("canvas"), ctx = cv.getContext("2d"), res = el.querySelector(".result");
    const colors = ["#f2a900", "#2b2f36", "#c9461f", "#3d4450", "#d8a227", "#262a31", "#8f3b20", "#474f5c"];
    let tasks = [], angle = 0, hideTimer = null;
    const wrap = (t, max) => { const w = t.split(" "), lines = [""]; for (const x of w) { if ((lines[lines.length - 1] + " " + x).trim().length > max) lines.push(x); else lines[lines.length - 1] = (lines[lines.length - 1] + " " + x).trim(); } return lines.slice(0, 3); };
    function draw() {
      const n = Math.max(1, tasks.length), r = 520, cx = 540, cy = 540, seg = Math.PI * 2 / n;
      ctx.clearRect(0, 0, 1080, 1080); ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
      for (let i = 0; i < n; i++) {
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, i * seg, (i + 1) * seg); ctx.closePath();
        ctx.fillStyle = colors[i % colors.length]; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.stroke();
        ctx.save(); ctx.rotate(i * seg + seg / 2); ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillStyle = i % 2 ? "#f4f1e8" : "#15120a"; ctx.font = `700 ${n > 10 ? 30 : 36}px Bahnschrift, Arial Narrow, Arial`;
        const lines = wrap(tasks[i] || "", n > 10 ? 18 : 16); lines.forEach((ln, k) => ctx.fillText(ln, r - 30, (k - (lines.length - 1) / 2) * 38));
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); ctx.fillStyle = "#0f1115"; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = "#f2a900"; ctx.stroke();
      ctx.restore(); ctx.fillStyle = "#f2a900"; ctx.font = "700 40px Bahnschrift, Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("PUBG", cx, cy);
    }
    on(m => {
      if (m.type === "state" && !el.dataset.spinning) { tasks = m.state.wheel.tasks; draw(); }
      if (m.type !== "spin") return;
      clearTimeout(hideTimer); tasks = m.tasks; el.dataset.spinning = "1";
      el.classList.remove("idle"); res.classList.remove("show"); el.querySelector(".by").textContent = `${m.by} çeviriyor…`;
      const n = tasks.length, seg = Math.PI * 2 / n;
      // ok üstte (-90°): hedef dilimin ortası oka gelsin
      const target = -Math.PI / 2 - (m.index * seg + seg / 2) + (Math.random() - .5) * seg * .6;
      const TAU = Math.PI * 2, start = angle % TAU;
      const finalAngle = target + TAU * Math.ceil((start - target) / TAU) + TAU * 7, t0 = performance.now(), dur = m.ms || 6000;
      (function step(now) {
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 4);
        angle = start + (finalAngle - start) * e; draw();
        if (p < 1) return requestAnimationFrame(step);
        el.querySelector(".rt").textContent = tasks[m.index]; res.classList.add("show");
        delete el.dataset.spinning;
        hideTimer = setTimeout(() => el.classList.add("idle"), 7000);
      })(t0);
    });
    draw();
  }

  /* ---------- oylama ---------- */
  function vote(el) {
    el.classList.add("box", "vote", "hidden"); let timer = null, data = null;
    function render() {
      const v = data; if (!v) { el.classList.add("hidden"); return; }
      el.classList.remove("hidden");
      const left = Math.max(0, Math.ceil((v.endsAt - Date.now()) / 1000));
      const max = Math.max(1, ...v.counts);
      el.innerHTML = `<div class="vt">🗳️ ${esc(v.title)}</div><div class="vs"><span>${v.done ? "Oylama bitti" : "Sohbete numarayı yaz!"}</span><span>${v.done ? "" : "⏱ " + left + " sn"} · ${v.total} oy</span></div>` +
        v.options.map((o, i) => `<div class="row ${v.done && v.winner === o ? "win" : ""}"><i style="width:${v.counts[i] / max * 100}%"></i><div><span><b>${i + 1}</b>${esc(o)}</span><span>${v.counts[i]}</span></div></div>`).join("") +
        (v.done ? `<div class="winner">${v.winner ? "🏆 " + esc(v.winner) : "Oy gelmedi"}</div>` : "");
    }
    on(m => { if (m.type !== "state") return; data = m.state.vote; render(); clearInterval(timer); if (data && !data.done) timer = setInterval(render, 1000); });
  }

  const widgets = { counter, alerts, wheel, vote };
  document.querySelectorAll("[data-widget]").forEach(el => widgets[el.dataset.widget]?.(el));
  window.PUBGOverlay = { state: () => lastState };
  connect();
})();

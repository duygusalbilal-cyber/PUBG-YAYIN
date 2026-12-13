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


  /* ---------- görsel efektler (kill, hediye, takip, chicken) ---------- */
  const BUILTIN = {
    kill: { ico: "💥", big: "KILL!", cls: "fx-kill" },
    doubleKill: { ico: "💥💥", big: "DOUBLE KILL!", cls: "fx-kill fx-x2" },
    tripleKill: { ico: "🔥", big: "TRIPLE KILL!", cls: "fx-kill fx-x3" },
    chicken: { ico: "🍗", big: "WINNER WINNER", small: "CHICKEN DINNER!", cls: "fx-chicken" },
    follow: { ico: "🪂", big: "+1 TAKİPÇİ", cls: "fx-follow" },
    giftSmall: { ico: "🎁", big: "HEDİYE!", cls: "fx-gift" },
    giftMid: { ico: "🎉", big: "SÜPER HEDİYE!", cls: "fx-gift fx-tmid" },
    giftBig: { ico: "💎", big: "EFSANE HEDİYE!", cls: "fx-gift fx-tbig" }
  };
  function chromaCanvas(video) {
    const cv = document.createElement("canvas"); const gl = cv.getContext("webgl", { premultipliedAlpha: false, alpha: true });
    if (!gl) return null;
    const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); return x; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 p;varying vec2 v;void main(){v=vec2((p.x+1.)/2.,1.-(p.y+1.)/2.);gl_Position=vec4(p,0,1);}"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, "precision mediump float;uniform sampler2D t;varying vec2 v;void main(){vec4 c=texture2D(t,v);float g=c.g-max(c.r,c.b);float a=1.-smoothstep(.08,.22,g);vec3 col=c.rgb;if(g>0.)col.g=max(c.r,c.b);gl_FragColor=vec4(col,a);}"));
    gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    (function frame() {
      if (!cv.isConnected && video.ended) return;
      if (video.readyState >= 2) {
        if (cv.width !== video.videoWidth) { cv.width = video.videoWidth; cv.height = video.videoHeight; gl.viewport(0, 0, cv.width, cv.height); }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (!video.ended) requestAnimationFrame(frame);
    })();
    return cv;
  }
  function effects(el) {
    el.classList.add("fx-layer"); const queue = []; let busy = false;
    function finish(node) { node.classList.add("fx-out"); setTimeout(() => { node.remove(); busy = false; next(); }, 350); }
    function place(node, m) {
      node.className = "fx fx-" + (m.position || "orta");
      if (m.position !== "tam") node.style.width = (m.size || 70) + "%";
    }
    function confetti(node, n) {
      const colors = ["#f2a900", "#ffcf4a", "#e5483b", "#5ccf6a", "#8fd3ff", "#fff"];
      for (let i = 0; i < n; i++) {
        const c = document.createElement("i"); c.className = "fx-bit";
        c.style.left = Math.random() * 100 + "%"; c.style.background = colors[i % colors.length];
        c.style.animationDelay = Math.random() * .6 + "s"; c.style.animationDuration = 1.6 + Math.random() * 1.4 + "s";
        c.style.setProperty("--dx", (Math.random() * 400 - 200) + "px"); node.appendChild(c);
      }
    }
    function next() {
      if (busy || !queue.length) return; busy = true; let m = queue.shift();
      const node = document.createElement("div"); place(node, m); el.appendChild(node);
      if (m.src && /\.(mp3|wav|ogg)$/i.test(m.src)) { // yalnız ses + hazır animasyon
        const a = new Audio(m.src); a.volume = (m.volume ?? 80) / 100; a.play().catch(() => { }); m = { ...m, src: "" };
      }
      if (m.src && /\.(gif|png|jpe?g|webp)$/i.test(m.src)) {
        const img = new Image(); img.src = m.src; node.appendChild(img); setTimeout(() => finish(node), 4000); return;
      }
      if (m.src) {
        const v = document.createElement("video"); v.src = m.src; v.playsInline = true; v.volume = (m.volume ?? 80) / 100;
        const show = m.chroma ? chromaCanvas(v) : null; node.appendChild(show || v); if (show) { v.style.display = "none"; node.appendChild(v); }
        const end = () => finish(node); v.onended = end; v.onerror = end; setTimeout(end, 30000);
        v.play().catch(() => { v.muted = true; v.play().catch(end); });
        return;
      }
      const b = BUILTIN[m.event] || BUILTIN.kill;
      const sub = m.event.startsWith("gift") ? `${esc(m.user || "")} · ${m.count || 1}× ${esc(m.gift || "")}` : m.event === "follow" ? esc(m.user || "") : m.event.endsWith("ill") && m.kills ? `Bu maç ${m.kills} kill` : esc(b.small || "");
      node.innerHTML = `<div class="fx-card ${b.cls}"><div class="fx-ico">${b.ico}</div><div class="fx-big">${b.big}</div>${sub ? `<div class="fx-sub">${sub}</div>` : ""}</div>`;
      if (/giftMid|giftBig|chicken|tripleKill/.test(m.event)) confetti(node, m.event === "giftBig" ? 90 : 45);
      setTimeout(() => finish(node), m.event === "giftBig" || m.event === "chicken" ? 4200 : 2600);
    }
    on(m => { if (m.type === "effect") { if (queue.length > 4) queue.shift(); queue.push(m); next(); } });
  }
  const widgets = { counter, alerts, wheel, vote, effects };
  document.querySelectorAll("[data-widget]").forEach(el => widgets[el.dataset.widget]?.(el));
  window.PUBGOverlay = { state: () => lastState };
  connect();
})();

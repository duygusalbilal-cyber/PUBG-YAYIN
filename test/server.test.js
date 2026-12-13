"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const WebSocket = require("ws");
const { createServer, norm } = require("../src/server");
const { pcmToWav, wavSeconds } = require("../src/tts");

const wait = ms => new Promise(r => setTimeout(r, ms));

test("Türkçe karşılaştırma", () => {
  assert.equal(norm("!ÇARK"), "cark");
  assert.equal(norm("Askerî Üs (Military)"), "askeri us military");
});

test("WAV başlığı ve süre", () => {
  const wav = pcmToWav(Buffer.alloc(48000), 24000);
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(Math.round(wavSeconds(wav) * 10) / 10, 1);
});

test("sayaç, oylama, çark ve uyarılar", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pubg-yayin-"));
  const s = createServer({ dataDir: dir, port: 0, log: () => { } });
  const port = await s.listen();
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?role=overlay`);
  const msgs = []; ws.on("message", b => msgs.push(JSON.parse(b)));
  await new Promise(r => ws.on("open", r));

  s.command({ cmd: "kill", delta: 1 }); s.command({ cmd: "kill", delta: 1 }); s.command({ cmd: "chicken", delta: 1 });
  assert.equal(s.publicState().counter.matchKills, 2);
  assert.equal(s.publicState().counter.chickens, 1);
  s.command({ cmd: "newMatch" });
  assert.equal(s.publicState().counter.matchKills, 0);
  assert.equal(s.publicState().counter.totalKills, 2);

  s.command({ cmd: "startVote", preset: "erangel", seconds: 30 });
  s.command({ cmd: "simChat", user: "a", comment: "1" });
  s.command({ cmd: "simChat", user: "b", comment: "pochinki" });
  s.command({ cmd: "simChat", user: "c", comment: "3" });
  s.command({ cmd: "simChat", user: "c", comment: "1" }); // fikrini değiştirdi
  s.command({ cmd: "simChat", user: "d", comment: "merhaba" });
  assert.deepEqual(s.publicState().vote.counts.slice(0, 3), [3, 0, 0]);
  s.command({ cmd: "endVote" });
  assert.equal(s.publicState().vote.winner, "Pochinki");

  s.command({ cmd: "alertSettings", giftVoice: false });
  s.command({ cmd: "wheelSettings", minDiamonds: 10, voice: false });
  s.command({ cmd: "simGift", user: "Ayşe", gift: "Gül", count: 5, diamonds: 5 });
  await wait(150);
  assert.ok(msgs.some(m => m.type === "alert" && m.kind === "gift" && m.user === "Ayşe"));
  assert.ok(!msgs.some(m => m.type === "spin"), "5 elmas çarkı çevirmemeli");
  s.command({ cmd: "simGift", user: "Mehmet", gift: "Aslan", count: 1, diamonds: 29999 });
  await wait(150);
  const spin = msgs.find(m => m.type === "spin");
  assert.ok(spin && spin.by === "Mehmet" && spin.index >= 0 && spin.index < spin.tasks.length);

  // görsel efektler: kill serisi, hediye seviyeleri, medya yükleme
  s.command({ cmd: "effectSettings", multiKillSec: 1 }); await wait(1100); // önceki kill serisi bitsin
  msgs.length = 0;
  s.command({ cmd: "kill", delta: 1 }); s.command({ cmd: "kill", delta: 1 }); s.command({ cmd: "kill", delta: 1 });
  s.command({ cmd: "simGift", user: "Ali", gift: "Gül", count: 1, diamonds: 1 });
  s.command({ cmd: "simGift", user: "Veli", gift: "Taç", count: 1, diamonds: 500 });
  s.command({ cmd: "simFollow", user: "Can" });
  await wait(150);
  assert.deepEqual(msgs.filter(m => m.type === "effect").map(m => m.event), ["kill", "doubleKill", "tripleKill", "giftSmall", "giftBig", "follow"]);
  const up = await fetch(`http://127.0.0.1:${port}/api/medya?event=kill&name=komik.mp4`, { method: "POST", body: Buffer.from("sahte-video") });
  assert.equal((await up.json()).ok, true);
  const file = s.publicState().effects.items.kill.file;
  assert.match(file, /^kill-\d+\.mp4$/);
  const got = await fetch(`http://127.0.0.1:${port}/medya/${file}`, { headers: { Range: "bytes=0-4" } });
  assert.equal(got.status, 206); assert.equal(await got.text(), "sahte");
  const bad = await fetch(`http://127.0.0.1:${port}/api/medya?event=kill&name=virus.exe`, { method: "POST", body: "x" });
  assert.equal(bad.status, 400);
  s.command({ cmd: "effectSettings", event: "kill", clear: true });
  assert.equal(s.publicState().effects.items.kill.file, "");

  ws.close(); await s.close();
  const saved = JSON.parse(fs.readFileSync(path.join(dir, "ayarlar.json"), "utf8"));
  assert.equal(saved.counter.totalKills, 5);
});

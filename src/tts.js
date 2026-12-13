"use strict";
/* Gemini ile Türkçe seslendirme. Anahtar yalnızca bu bilgisayarda saklanır. */
const API = "https://generativelanguage.googleapis.com/v1beta";
const STYLES = {
  enerjik: "Coşkulu, enerjik bir Türk oyun yayıncısı gibi, heyecanlı ve hızlı söyle",
  sakin: "Sakin, net ve samimi bir Türk yayıncı gibi söyle",
  spiker: "Maç anlatan heyecanlı bir Türk spiker gibi söyle"
};
let models = null;

async function listModels(key) {
  if (models) return models;
  const names = []; let token = "";
  do {
    const r = await fetch(`${API}/models?pageSize=200${token ? "&pageToken=" + token : ""}`, { headers: { "x-goog-api-key": key } });
    if (!r.ok) throw new Error(r.status === 400 || r.status === 403 ? "Gemini anahtarı geçersiz" : "Model listesi alınamadı (HTTP " + r.status + ")");
    const j = await r.json();
    for (const m of j.models || []) if (/tts/i.test(m.name) && (m.supportedGenerationMethods || []).includes("generateContent")) names.push(m.name.replace("models/", ""));
    token = j.nextPageToken || "";
  } while (token);
  const ver = n => parseFloat((n.match(/(\d+(?:\.\d+)?)/) || [])[1] || 0);
  const score = n => ver(n) * 10 - (/lite/.test(n) ? 3 : 0) - (/preview/.test(n) ? 1 : 0) - (/pro/.test(n) ? 2 : 0); // en yeni Flash TTS önce (ucuz ve hızlı)
  models = names.sort((a, b) => score(b) - score(a));
  if (!models.length) throw new Error("Bu anahtarla seslendirme modeli görünmüyor");
  return models;
}

function pcmToWav(pcm, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
const wavSeconds = wav => Math.max(0, (wav.length - 44) / (wav.readUInt32LE(28) || 48000));

async function speak(key, text, voice = "Fenrir", style = "enerjik") {
  const list = await listModels(key); let last;
  for (const model of list.slice(0, 3)) {
    try {
      const r = await fetch(`${API}/models/${model}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `${STYLES[style] || STYLES.enerjik}: ${text}` }] }],
          generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } }
        })
      });
      if (!r.ok) { const t = await r.text(); throw new Error(r.status === 429 ? "Gemini kotası dolu" : `HTTP ${r.status} ${t.slice(0, 120)}`); }
      const j = await r.json();
      const part = (j.candidates?.[0]?.content?.parts || []).find(p => p.inlineData);
      if (!part) throw new Error("ses dönmedi");
      const buf = Buffer.from(part.inlineData.data, "base64");
      const mime = part.inlineData.mimeType || "";
      if (/wav/.test(mime)) return buf;
      return pcmToWav(buf, +((mime.match(/rate=(\d+)/) || [])[1]) || 24000);
    } catch (e) { last = e; if (/geçersiz|kota/.test(e.message)) break; }
  }
  throw last || new Error("seslendirme başarısız");
}

module.exports = { speak, pcmToWav, wavSeconds, reset: () => { models = null; }, STYLES };

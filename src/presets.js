"use strict";
/* Hazır oylamalar ve çark görevleri (panelden değiştirilebilir) */
const presets = {
  erangel: { name: "Erangel · Nereye atlayalım?", options: ["Pochinki", "Okul (School)", "Askerî Üs (Military)", "Georgopol", "Rozhok", "Yasnaya Polyana", "Mylta Power", "Novorepnoye"] },
  miramar: { name: "Miramar · Nereye atlayalım?", options: ["Pecado", "Hacienda del Patrón", "Los Leones", "El Pozo", "San Martín", "Hapishane (Prison)", "Power Grid", "Chumacera"] },
  sanhok: { name: "Sanhok · Nereye atlayalım?", options: ["Bootcamp", "Paradise Resort", "Ruins", "Pai Nan", "Camp Alpha", "Ha Tinh", "Docks", "Quarry"] },
  vikendi: { name: "Vikendi · Nereye atlayalım?", options: ["Castle", "Goroka", "Villa", "Podvosto", "Cosmodrome", "Dino Park", "Volnova", "Milnar"] },
  silah: { name: "Bu maç ana silah ne olsun?", options: ["M416", "AKM", "M762", "SCAR-L", "UMP45", "Vector", "Kar98k", "Mini14"] },
  mod: { name: "Sıradaki maç hangi mod?", options: ["Solo", "Duo", "Squad", "TDM", "Arena"] }
};

const defaultTasks = [
  "Bu maç sadece tabanca",
  "Sadece pompalı (shotgun)",
  "Araç kullanmak yasak",
  "Sıcak bölgeye atla",
  "Dürbün yok, sadece kırmızı nokta",
  "İlk kill yumruk ya da tava ile",
  "İlk 3 dakika hep eğilerek yürü",
  "Sadece sniper",
  "Yelek giymek yasak",
  "Uçaktan ilk atlayan ol",
  "İzleyici silahını seçsin",
  "Şanslısın! Görev yok 🎉"
];

module.exports = { presets, defaultTasks };

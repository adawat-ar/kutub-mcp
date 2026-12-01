// يبني data/quran.json:
//  - النص العثماني (حفص، مطابق لخط مجمع الملك فهد) من QuranEnc.com
//  - النص الإملائي المجرد للبحث فقط من Tanzil.net (Simple Clean) — منقول حرفيًا
// الاستخدام: node scripts/update-quran.js
import fs from 'node:fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const j = async (u) => { for (let i = 0; i < 4; i++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); if (r.ok) return r.json(); } catch {} await sleep(1500 * (i + 1)); } throw new Error(u); };

const names = await j('https://quranenc.com/api/v1/translations/sowar_names?iso_code=ar');
const tz = await (await fetch('https://tanzil.net/pub/download/index.php?marks=true&sajdah=true&tatweel=true&quranType=simple-clean&outType=txt-2&agree=true')).text();
const clean = {};
for (const line of tz.split('\n')) { const m = line.match(/^(\d+)\|(\d+)\|(.*)$/); if (m) clean[`${m[1]}:${m[2]}`] = m[3].trim(); }

const surahs = [];
const queue = Array.from({ length: 114 }, (_, i) => i + 1);
const res = {};
await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) {
    const s = queue.shift();
    const r = await j(`https://quranenc.com/api/v1/translation/sura/english_saheeh/${s}`);
    res[s] = r.result.map((a) => ({ a: +a.aya, t: a.arabic_text, c: clean[`${s}:${a.aya}`] || '' }));
  }
}));
for (let s = 1; s <= 114; s++) surahs.push({ n: s, name: names[s] || names[String(s)], ayat: res[s] });
const total = surahs.reduce((n, s) => n + s.ayat.length, 0);
const missing = surahs.flatMap((s) => s.ayat.filter((a) => !a.c).map((a) => `${s.n}:${a.a}`));
fs.writeFileSync(new URL('../data/quran.json', import.meta.url), JSON.stringify({
  source: { uthmani: 'QuranEnc.com — نص المصحف العثماني (رواية حفص) المطابق لخط مجمع الملك فهد لطباعة المصحف الشريف', search: 'Tanzil Quran Text (Simple Clean), Copyright (C) Tanzil Project, CC BY 3.0 — https://tanzil.net' },
  updated: new Date().toISOString().slice(0, 10),
  surahs,
}));
console.log('سور', surahs.length, 'آيات', total, 'بدون نص بحث', missing.length, missing.slice(0, 5));

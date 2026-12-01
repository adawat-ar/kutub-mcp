// يحدّث data/tafsir/*.json من QuranEnc.com (مسموح التحميل وإعادة النشر وفق شروطهم: دون تعديل، مع ذكر المصدر ورقم الإصدار)
//  - التفسير الميسّر (مجمع الملك فهد)        arabic_moyassar
//  - المختصر في التفسير (مركز تفسير)          arabic_mokhtasar
//  - تفسير السعدي (تيسير الكريم الرحمن)        arabic_saadi
import fs from 'node:fs';
const B = 'https://quranenc.com/api/v1';
const dir = new URL('../data/tafsir/', import.meta.url);
fs.mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const j = async (u) => { for (let i = 0; i < 4; i++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); if (r.ok) return r.json(); } catch {} await sleep(1500 * (i + 1)); } throw new Error(u); };
const pool = async (n, items, fn) => { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); })); };
const suras = Array.from({ length: 114 }, (_, i) => i + 1);

const META = {
  moyassar: { key: 'arabic_moyassar', title: 'التفسير الميسّر', by: 'نخبة من العلماء، مجمع الملك فهد لطباعة المصحف الشريف', kind: 'translation' },
  mokhtasar: { key: 'arabic_mokhtasar', title: 'المختصر في تفسير القرآن الكريم', by: 'مركز تفسير للدراسات القرآنية', kind: 'translation' },
  saadi: { key: 'arabic_saadi', title: 'تيسير الكريم الرحمن في تفسير كلام المنان (تفسير السعدي)', by: 'الشيخ عبد الرحمن بن ناصر السعدي (ت 1376هـ)', kind: 'tafsir' },
};

for (const [id, m] of Object.entries(META)) {
  const upd = await j(`${B}/${m.kind === 'tafsir' ? 'tafsirs' : 'translations'}/updates?key=${m.key}`);
  const out = { id, ...m, version: upd.version, source: `QuranEnc.com — https://quranenc.com/ar/browse/${m.key}`, data: {} };
  if (m.kind === 'translation') {
    await pool(6, suras, async (s) => {
      const r = await j(`${B}/translation/sura/${m.key}/${s}`);
      for (const a of r.result) out.data[`${s}:${a.aya}`] = a.translation.trim();
    });
  } else {
    out.segments = [];
    await pool(6, suras, async (s) => {
      const r = await j(`${B}/tafsir/sura/${m.key}/${s}`);
      for (const x of r.result) out.segments.push({ s, f: +x.from_aya, t: +x.to_aya, type: x.type, text: x.text.trim() });
    });
    out.segments.sort((a, b) => a.s - b.s || a.f - b.f);
    delete out.data;
  }
  fs.writeFileSync(new URL(`${id}.json`, dir), JSON.stringify(out));
  console.log(id, m.title, 'v' + upd.version, m.kind === 'tafsir' ? out.segments.length + ' مقطع' : Object.keys(out.data).length + ' آية');
}

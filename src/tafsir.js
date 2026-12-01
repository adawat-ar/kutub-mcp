// التفاسير: الميسّر، المختصر، السعدي — من QuranEnc.com
import { readFileSync } from 'node:fs';
import { normalize } from 'arabic-match';
import { resolveSurah, surahs } from './quran.js';

const load = (id) => JSON.parse(readFileSync(new URL(`../data/tafsir/${id}.json`, import.meta.url), 'utf8'));
export const BOOKS = Object.fromEntries(['moyassar', 'mokhtasar', 'saadi'].map((id) => [id, load(id)]));
export const BOOK_IDS = Object.keys(BOOKS);
export const bookInfo = (id) => { const b = BOOKS[id]; return { id, title: b.title, by: b.by, version: b.version, source: b.source }; };

// أنواع مقاطع السعدي التي تُعرض مع تفسير الآية (المقطع = نص الآيات نفسه فلا نكرره)
const SAADI_SHOW = new Set(['تفسير آية', 'تكملة تفسير الآية', 'تمهيد للآيات', 'تمهيد للمقطع', 'خاتمة للآيات السابقة', 'فوائد للآيات', 'تفسير البسملة']);

function saadiFor(s, a) {
  return BOOKS.saadi.segments.filter((x) => x.s === s && x.f > 0 && x.f <= a && a <= x.t && SAADI_SHOW.has(x.type));
}

/** تفسير آية واحدة من كتاب واحد */
export function tafsirOf(id, s, a) {
  const b = BOOKS[id];
  if (id === 'saadi') {
    const segs = saadiFor(s, a);
    return segs.length ? segs.map((x) => (x.type === 'تفسير آية' ? x.text : `[${x.type}] ${x.text}`)).join('\n\n') : null;
  }
  return b.data[`${s}:${a}`] || null;
}

/** تفسير آية أو مجموعة آيات من كتاب أو أكثر */
export function getTafsir(surah, from, to, books = ['moyassar', 'saadi']) {
  const s = resolveSurah(surah);
  if (!s) throw new Error(`لم أتعرف على السورة «${surah}»`);
  const su = surahs[s - 1];
  const f = Math.max(1, from | 0 || 1);
  const t = Math.min(su.ayat.length, to == null ? f : to | 0);
  if (f > su.ayat.length) throw new Error(`سورة ${su.name} عدد آياتها ${su.ayat.length}`);
  if (t - f > 9) throw new Error('الحد الأقصى 10 آيات في الطلب الواحد للتفسير');
  const ids = books.filter((b) => BOOKS[b]);
  if (!ids.length) throw new Error(`الكتب المتاحة: ${BOOK_IDS.join('، ')}`);
  const ayat = [];
  for (let a = f; a <= t; a++) {
    const seen = new Set(); // السعدي قد يفسر عدة آيات بمقطع واحد
    ayat.push({
      ayah: a,
      text: su.ayat[a - 1].t,
      tafasir: ids.map((id) => {
        let txt = tafsirOf(id, s, a);
        if (id === 'saadi' && txt) { if (seen.has(txt)) txt = '(انظر التفسير السابق)'; seen.add(txt); }
        return { id, title: BOOKS[id].title, text: txt };
      }),
    });
  }
  return { surah: s, surahName: su.name, ayat };
}

// ---------- البحث في التفاسير ----------
const NORM = { diacritics: true, tatweel: true, alef: true, taMarbuta: true, alefMaqsura: true, hamza: true, punctuation: true, spaces: true };
const norm = (x) => normalize(String(x || ''), NORM);
const STOP = new Set(['في', 'من', 'على', 'عن', 'الى', 'ان', 'ما', 'لا', 'ثم', 'قد', 'هو', 'او', 'ذلك', 'هذا', 'التي', 'الذي']);
const PREFIXES = ['وال', 'بال', 'فال', 'كال', 'لل', 'ال', 'و', 'ب', 'ف', 'ل'];
const stem = (w) => { for (const p of PREFIXES) if (w.startsWith(p) && w.length - p.length >= 3) return w.slice(p.length); return w; };

const docs = []; // { book, s, a, n }
for (const id of ['moyassar', 'mokhtasar']) for (const [k, v] of Object.entries(BOOKS[id].data)) { const [s, a] = k.split(':').map(Number); docs.push({ book: id, s, a, n: norm(v) }); }
for (const x of BOOKS.saadi.segments) if (x.f > 0 && SAADI_SHOW.has(x.type)) docs.push({ book: 'saadi', s: x.s, a: x.f, to: x.t, n: norm(x.text) });
const wordsOf = docs.map((d) => d.n.split(' ').map(stem));
const stemsOf = wordsOf.map((w) => new Set(w));

export function searchTafsir(query, { book, limit = 10 } = {}) {
  const q = norm(query);
  let toks = q.split(' ').filter((w) => w && !STOP.has(w)).map(stem);
  if (!toks.length) toks = q.split(' ').map(stem);
  const res = [];
  docs.forEach((d, i) => {
    if (book && d.book !== book) return;
    const exact = q.length >= 4 && d.n.includes(q);
    if (!exact && !toks.every((t) => stemsOf[i].has(t))) return;
    // كثافة الموضوع: كم مرة تكررت كلمات البحث في النص، نسبةً لطوله
    const hits = wordsOf[i].reduce((n, w) => n + (toks.includes(w) ? 1 : 0), 0);
    const density = hits / Math.sqrt(wordsOf[i].length + 5);
    res.push({ d, score: (exact ? 3 : 0) + hits + density * 4 });
  });
  res.sort((x, y) => y.score - x.score);
  return {
    total: res.length,
    items: res.slice(0, limit).map(({ d }) => ({ book: d.book, title: BOOKS[d.book].title, surah: d.s, surahName: surahs[d.s - 1].name, ayah: d.a, to: d.to && d.to !== d.a ? d.to : undefined, text: tafsirOf(d.book, d.s, d.a) })),
  };
}

// المصحف: تحميل، بحث، وجلب الآيات
import { readFileSync } from 'node:fs';
import { normalize, distance, isArabic, fixKeyboard } from 'arabic-match';

const Q = JSON.parse(readFileSync(new URL('../data/quran.json', import.meta.url), 'utf8'));
export const QURAN_SOURCE = Q.source;
export const surahs = Q.surahs;
export const TOTAL_AYAT = surahs.reduce((n, s) => n + s.ayat.length, 0);

const NORM = { diacritics: true, tatweel: true, alef: true, taMarbuta: true, alefMaqsura: true, hamza: true, punctuation: true, spaces: true };
const norm = (s) => normalize(String(s || ''), NORM);

// ---------- أسماء السور ----------
const nameKey = (s) => norm(s).replace(/^سوره\s+/, '').replace(/^ال/, '').replace(/\s+/g, '');
const byName = new Map(surahs.map((s) => [nameKey(s.name), s.n]));
export function resolveSurah(x) {
  if (x == null) return null;
  const n = Number(x);
  if (Number.isInteger(n) && n >= 1 && n <= 114) return n;
  const k = nameKey(x);
  if (byName.has(k)) return byName.get(k);
  let best = null;
  let bd = 2;
  for (const [name, num] of byName) {
    const d = distance(k, name, { confusable: true });
    if (d < bd) { bd = d; best = num; }
  }
  return best;
}

// ---------- الفهرس ----------
const PREFIXES = ['وبال', 'وال', 'بال', 'فال', 'كال', 'لل', 'ال', 'و', 'ف', 'ب', 'ل'];
const stem = (w) => { for (const p of PREFIXES) if (w.startsWith(p) && w.length - p.length >= 3) return w.slice(p.length); return w; };
const STOP = new Set(['في', 'من', 'على', 'عن', 'الى', 'ان', 'ما', 'لا', 'ثم', 'قد', 'هو', 'هم', 'او', 'ام', 'به', 'له', 'لهم']);

const ayat = []; // { s, a, n (normalized clean), w (stems) }
const postings = new Map();
for (const s of surahs) {
  for (const a of s.ayat) {
    const n = norm(a.c);
    const i = ayat.push({ s: s.n, a: a.a, n }) - 1;
    for (const w of n.split(' ')) {
      const st = stem(w);
      if (!postings.has(st)) postings.set(st, new Set());
      postings.get(st).add(i);
    }
  }
}
const vocab = [...postings.keys()];

const tol = (len) => (len <= 3 ? 0.5 : len <= 6 ? 1 : 2);
const expCache = new Map();
function expand(st) {
  if (expCache.has(st)) return expCache.get(st);
  const out = new Map([[st, 1]]);
  if (st.length >= 3) {
    for (const v of vocab) {
      if (v === st || Math.abs(v.length - st.length) > 1) continue;
      const d = distance(st, v, { confusable: true });
      if (d <= tol(Math.max(v.length, st.length))) out.set(v, d <= 0.5 ? 0.8 : 0.6);
    }
  }
  if (expCache.size > 5000) expCache.clear();
  expCache.set(st, out);
  return out;
}

export function ayah(s, a) {
  const su = surahs[s - 1];
  const x = su?.ayat[a - 1];
  return x ? { surah: s, surahName: su.name, ayah: a, text: x.t } : null;
}

function searchCore(query, { limit = 10, surah } = {}) {
  const q = norm(query);
  if (q.length < 2) return [];
  const sFilter = surah ? resolveSurah(surah) : null;
  let toks = q.split(' ').filter((w) => !STOP.has(w));
  if (!toks.length) toks = q.split(' ');
  const scores = new Map();
  const hits = new Map();
  for (const w of toks) {
    const seen = new Map();
    for (const [v, f] of expand(stem(w))) for (const i of postings.get(v) || []) seen.set(i, Math.max(seen.get(i) || 0, f));
    for (const [i, f] of seen) { scores.set(i, (scores.get(i) || 0) + f); hits.set(i, (hits.get(i) || 0) + 1); }
  }
  const res = [];
  for (const [i, sc] of scores) {
    const x = ayat[i];
    if (sFilter && x.s !== sFilter) continue;
    const exact = x.n.includes(q);
    if (!exact && hits.get(i) < toks.length) continue; // كل الكلمات لازم تكون موجودة
    res.push({ i, score: sc + (exact ? 100 : 0) - x.n.length / 1000 });
  }
  res.sort((a, b) => b.score - a.score || a.i - b.i);
  return { total: res.length, items: res.slice(0, limit).map(({ i }) => ayah(ayat[i].s, ayat[i].a)) };
}

export function searchQuran(query, opts = {}) {
  let r = searchCore(query, opts);
  if (!r.total && !isArabic(query) && /[a-z;',.\[\]`]/i.test(query)) {
    const fixed = fixKeyboard(query, { to: 'ar' });
    if (fixed !== query) { const r2 = searchCore(fixed, opts); if (r2.total) return { ...r2, correctedQuery: fixed }; }
  }
  return r.items ? r : { total: 0, items: [] };
}

export function getAyat(surah, from = 1, to) {
  const s = resolveSurah(surah);
  if (!s) throw new Error(`لم أتعرف على السورة «${surah}»`);
  const su = surahs[s - 1];
  const f = Math.max(1, from | 0 || 1);
  const t = Math.min(su.ayat.length, to == null ? f : to | 0);
  if (f > su.ayat.length) throw new Error(`سورة ${su.name} عدد آياتها ${su.ayat.length}`);
  if (t - f > 49) throw new Error('الحد الأقصى 50 آية في الطلب الواحد');
  const out = [];
  for (let a = f; a <= t; a++) out.push(ayah(s, a));
  return { surah: s, surahName: su.name, count: su.ayat.length, ayat: out };
}

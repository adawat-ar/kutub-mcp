import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../src/quran.js';

const first = (q, o) => { const x = Q.searchQuran(q, o).items[0]; return x && `${x.surah}:${x.ayah}`; };
const has = (q, ref) => Q.searchQuran(q, { limit: 5 }).items.some((x) => `${x.surah}:${x.ayah}` === ref);

test('المصحف كامل: 114 سورة و6236 آية (حفص)', () => {
  assert.equal(Q.surahs.length, 114);
  assert.equal(Q.TOTAL_AYAT, 6236);
  assert.equal(Q.surahs[1].ayat.length, 286);
});
import { readFileSync } from 'node:fs';
test('النص العثماني يُعرض حرفيًا كما في الملف المصدر', () => {
  const raw = JSON.parse(readFileSync(new URL('../data/quran.json', import.meta.url), 'utf8'));
  for (const [s, a] of [[1, 1], [2, 255], [112, 1], [114, 6]]) assert.equal(Q.ayah(s, a).text, raw.surahs[s - 1].ayat[a - 1].t);
  assert.ok(Q.ayah(1, 1).text.startsWith('بِسۡمِ'));
});
test('بحث بجزء من آية', () => {
  assert.equal(first('قل هو الله احد'), '112:1');
  assert.equal(first('رب اشرح لي صدري'), '20:25');
  assert.ok(has('الله لا اله الا هو الحي القيوم', '2:255'));
  assert.ok(has('وقل رب زدني علما', '20:114'));
});
test('أخطاء الكتابة', () => {
  assert.equal(first('قل هو اللة احد'), '112:1');
  assert.ok(has('ان مع العصر يسرا', '94:6'));
});
test('أقوال ليست من القرآن ترجع فاضي', () => {
  for (const q of ['الجنة تحت اقدام الامهات', 'النظافة من الايمان', 'اطلبوا العلم ولو في الصين']) assert.equal(Q.searchQuran(q).total, 0, q);
});
test('الحصر في سورة', () => {
  assert.ok(Q.searchQuran('الصبر', { surah: 'البقرة', limit: 50 }).items.every((x) => x.surah === 2));
});
test('السورة بالاسم أو الرقم، مع أخطاء', () => {
  assert.equal(Q.resolveSurah('البقره'), 2);
  assert.equal(Q.resolveSurah('سورة يس'), 36);
  assert.equal(Q.resolveSurah('الاخلاص'), 112);
  assert.equal(Q.resolveSurah(18), 18);
});
test('عرض مجموعة آيات وحدودها', () => {
  assert.equal(Q.getAyat('الكهف', 1, 10).ayat.length, 10);
  assert.throws(() => Q.getAyat('الفاتحة', 8), /عدد آياتها 7/);
  assert.throws(() => Q.getAyat(2, 1, 100), /50/);
});

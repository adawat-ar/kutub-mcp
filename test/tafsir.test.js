import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/tafsir.js';

test('الكتب الثلاثة كاملة', () => {
  assert.deepEqual(T.BOOK_IDS.sort(), ['mokhtasar', 'moyassar', 'saadi']);
  assert.equal(Object.keys(T.BOOKS.moyassar.data).length, 6236);
  assert.equal(Object.keys(T.BOOKS.mokhtasar.data).length, 6236);
  assert.ok(T.BOOKS.saadi.segments.length > 7000);
});
test('تفسير آية من الكتب الثلاثة', () => {
  const r = T.getTafsir('البقرة', 255, 255, ['moyassar', 'mokhtasar', 'saadi']);
  assert.equal(r.surah, 2);
  for (const t of r.ayat[0].tafasir) assert.ok(t.text && t.text.length > 50, t.id);
});
test('النص منقول كما هو من المصدر', () => {
  assert.equal(T.getTafsir(112, 1, 1, ['moyassar']).ayat[0].tafasir[0].text, T.BOOKS.moyassar.data['112:1']);
});
test('آية لم يفسرها السعدي استقلالًا ترجع null بصدق', () => {
  assert.equal(T.tafsirOf('saadi', 36, 1), null);
});
test('حدود الطلب', () => {
  assert.throws(() => T.getTafsir(2, 1, 20), /10/);
  assert.throws(() => T.getTafsir('الفاتحة', 9), /عدد آياتها 7/);
});
test('البحث بالموضوع يقدّم الآيات الأساسية', () => {
  const top = (q) => T.searchTafsir(q, { limit: 4 }).items.map((x) => `${x.surah}:${x.ayah}`);
  assert.ok(top('الربا').includes('2:275'));
  assert.ok(top('ليلة القدر').some((k) => k.startsWith('97:')));
});

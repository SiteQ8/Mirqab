// The writing rules of the site, kept by a test so that a hurried edit cannot get past them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOT, walk } from './helpers.mjs';

const EXTS = ['.js', '.mjs', '.json', '.html', '.css', '.md', '.txt', '.svg'];
const files = [...new Set(walk('.', EXTS))];
const RETIRED = [
  'مفتوح المصدر', 'مفتوحة المصدر', ' بشكل ', ' يتم ', ' تتم ', ' كافة ', 'بيانات الاعتماد', 'الجدار الناري',
  'الأطراف الثالثة', 'لوحة القيادة', 'منزوعة السلاح', 'مؤرخ البيانات', 'في أثناء ',
];

function where(rule) {
  const bad = [];
  for (const f of files) {
    if (f.endsWith('style.test.mjs')) continue;
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => { if (rule(line)) bad.push(`${f.replace(ROOT, '')}:${i + 1}`); });
  }
  return bad;
}

test('no long dashes', () => {
  assert.deepEqual(where((l) => /[\u2012-\u2015\u2212]/.test(l)), []);
});

test('Arabic carries no diacritics', () => {
  assert.deepEqual(where((l) => /[\u0621-\u064a][\u064b-\u0652\u0670]/.test(l)), []);
});

test('retired Arabic wordings stay out', () => {
  assert.deepEqual(where((l) => RETIRED.some((w) => l.includes(w))), []);
});

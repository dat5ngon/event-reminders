import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../i18n.js';
import '../lunar.js';
import '../events.js';

const I = globalThis.I18n;
const E = globalThis.LunarEvents;
// Names only: a translation may use a placeholder more than once
const placeholders = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join(',');

test('Vietnamese and English have the same keys, placeholders and list lengths', () => {
    const vi = I.STRINGS.vi;
    const en = I.STRINGS.en;
    assert.deepEqual(Object.keys(vi).sort(), Object.keys(en).sort());
    for (const key of Object.keys(vi)) {
        if (Array.isArray(vi[key])) assert.equal(vi[key].length, en[key].length, key);
        else assert.equal(placeholders(vi[key]), placeholders(en[key]), key);
    }
    assert.equal(vi.weekdaysFull.length, 7);
    assert.equal(vi.monthsStrip.length, 12);
});

test('every data-i18n key used in index.html exists', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const keys = [...html.matchAll(/data-i18n(?:-aria|-title)?="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(keys.length > 50);
    for (const key of keys) assert.ok(key in I.STRINGS.vi, key);
});

test('t fills placeholders and defaults to Vietnamese', () => {
    I.setLanguage('fr');
    assert.equal(I.language(), 'vi');
    assert.equal(I.t('relIn', { n: 3 }), 'còn 3 ngày');
    I.setLanguage('en');
    assert.equal(I.t('relIn', { n: 3 }), 'in 3 days');
    assert.equal(I.t('no-such-key'), 'no-such-key');
    I.setLanguage('vi');
});

test('settings default to Vietnamese and dd/mm/yyyy; unknown date formats are dropped', () => {
    assert.deepEqual([E.defaultSettings().language, E.defaultSettings().dateFormat], ['vi', 'dmy']);
    assert.equal(E.sanitizeData({ settings: { dateFormat: 'ymd' } }).data.settings.dateFormat, 'ymd');
    assert.equal(E.sanitizeData({ settings: { dateFormat: 'yyyy' } }).data.settings.dateFormat, 'dmy');
    assert.equal(E.sanitizeData({}).data.settings.dateFormat, 'dmy');
});

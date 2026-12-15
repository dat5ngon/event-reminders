import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../lunar.js';
import '../widget-data.js';

const W = globalThis.WidgetData;

test('widget card shows weekday, solar date and lunar date with the can-chi year', () => {
    assert.deepEqual(W.today(new Date(2026, 1, 17)), {
        weekday: 'Thứ Ba', solar: '17/02/2026', lunar: 'Âm lịch 1/1, năm Bính Ngọ', note: 'Mùng 1'
    });
});

test('widget card marks Rằm and leaves ordinary days without a note', () => {
    assert.equal(W.today(new Date(2026, 2, 3)).note, 'Rằm');
    assert.equal(W.today(new Date(2026, 2, 4)).note, '');
});

test('widget card marks a leap month', () => {
    // 2025 has a leap 6th month starting Jul 25, 2025
    assert.match(W.today(new Date(2025, 6, 25)).lunar, /^Âm lịch 1\/6 \(nhuận\), năm Ất Tỵ$/);
});

test('widget preview data matches what the card computes for that date', () => {
    const preview = JSON.parse(readFileSync(new URL('../widgets/today-data.json', import.meta.url), 'utf8'));
    assert.deepEqual(W.today(new Date(2026, 11, 15)), preview);
});

test('manifest widget points at files that exist and every template field is in the data', () => {
    const manifest = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
    const widget = manifest.widgets[0];
    const template = readFileSync(new URL('../' + widget.ms_ac_template, import.meta.url), 'utf8');
    JSON.parse(template);
    const fields = [...template.matchAll(/\$\{(\w+)/g)].map((m) => m[1]);
    const data = W.today(new Date());
    for (const f of fields) assert.ok(f in data, 'template field ' + f);
    for (const src of [widget.data, ...widget.icons.map((i) => i.src), ...widget.screenshots.map((s) => s.src), ...manifest.icons.map((i) => i.src)]) {
        readFileSync(new URL('../' + src, import.meta.url));
    }
});

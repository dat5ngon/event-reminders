import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../lunar.js';
import '../events.js';
import '../widget-data.js';

const W = globalThis.WidgetData;

// Sample data behind widgets/today-data.json (the widget picker preview), seen on Tue 15/12/2026
const SAMPLE = {
    settings: { dateFormat: 'dmy' },
    events: [
        { id: 'a', title: 'Sinh nhật Lan', repeat: 'yearly', calendar: 'solar', month: 1, day: 1 },
        { id: 'b', title: 'Giỗ ông', repeat: 'yearly', calendar: 'lunar', month: 11, day: 20 },
        { id: 'c', title: 'Họp gia đình', repeat: 'weekly', weekday: 2, startDate: '2026-12-16' },
        { id: 'd', title: 'Khám răng', repeat: 'once', calendar: 'solar', year: 2027, month: 1, day: 20 }
    ]
};

test('widget card shows weekday, solar date and lunar date with the can-chi year', () => {
    const card = W.today(new Date(2026, 1, 17), null);
    assert.equal(card.weekday, 'Thứ Ba');
    assert.equal(card.solar, '17/02/2026');
    assert.equal(card.lunar, 'Âm lịch 1/1, năm Bính Ngọ');
    assert.equal(card.note, 'Mùng 1');
});

test('widget card marks Rằm and leaves ordinary days without a note', () => {
    assert.equal(W.today(new Date(2026, 2, 3), null).note, 'Rằm');
    assert.equal(W.today(new Date(2026, 2, 4), null).note, '');
});

test('widget card marks a leap month', () => {
    // 2025 has a leap 6th month starting Jul 25, 2025
    assert.match(W.today(new Date(2025, 6, 25), null).lunar, /^Âm lịch 1\/6 \(nhuận\), năm Ất Tỵ$/);
});

test('widget lists the next 3 personal events, soonest first, with the lunar ones on their solar day', () => {
    assert.deepEqual(W.today(new Date(2026, 11, 15), SAMPLE).upcoming, [
        { when: 'T4, 16/12', title: 'Họp gia đình', rel: 'Ngày mai' },
        { when: 'T2, 28/12', title: 'Giỗ ông', rel: 'còn 13 ngày' },
        { when: 'T6, 01/01', title: 'Sinh nhật Lan', rel: 'còn 17 ngày' }
    ]);
});

test('widget includes today, skips past one-time events and anything beyond the window', () => {
    const data = { events: [
        { id: 'p', title: 'Đã qua', repeat: 'once', calendar: 'solar', year: 2026, month: 12, day: 1 },
        { id: 't', title: 'Hôm nay', repeat: 'once', calendar: 'solar', year: 2026, month: 12, day: 15 },
        { id: 'f', title: 'Xa', repeat: 'yearly', calendar: 'solar', month: 6, day: 20 }
    ] };
    const card = W.today(new Date(2026, 11, 15), data);
    assert.deepEqual(card.upcoming, [{ when: 'T3, 15/12', title: 'Hôm nay', rel: 'Hôm nay' }]);
    assert.equal(card.hasUpcoming, true);
});

test('widget follows the date format and explains an empty list', () => {
    const data = { settings: { dateFormat: 'mdy' }, events: [SAMPLE.events[0]] };
    assert.equal(W.today(new Date(2026, 11, 15), data).upcoming[0].when, 'T6, 01/01');
    assert.equal(W.today(new Date(2026, 11, 20), { settings: { dateFormat: 'ymd' }, events: [SAMPLE.events[1]] }).upcoming[0].when, 'T2, 12-28');
    const none = W.today(new Date(2026, 11, 15), { events: [] });
    assert.equal(none.hasUpcoming, false);
    assert.match(none.emptyText, /Không có sự kiện trong 60 ngày tới/);
    assert.match(W.today(new Date(2026, 11, 15), null).emptyText, /Mở ứng dụng/);
});

test('widget drops invalid stored events through sanitizeData', () => {
    const data = { events: [{ id: 'bad', title: '', repeat: 'yearly', calendar: 'solar', month: 13, day: 1 }, SAMPLE.events[0]] };
    assert.deepEqual(W.today(new Date(2026, 11, 15), data).upcoming.map((r) => r.title), ['Sinh nhật Lan']);
});

test('widget preview data matches what the card computes for the sample', () => {
    const preview = JSON.parse(readFileSync(new URL('../widgets/today-data.json', import.meta.url), 'utf8'));
    assert.deepEqual(W.today(new Date(2026, 11, 15), SAMPLE), preview);
});

test('manifest widget points at files that exist and every template field is in the data', () => {
    const manifest = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
    const widget = manifest.widgets[0];
    const template = readFileSync(new URL('../' + widget.ms_ac_template, import.meta.url), 'utf8');
    JSON.parse(template);
    const card = W.today(new Date(2026, 11, 15), SAMPLE);
    const fields = { ...card, ...card.upcoming[0] };
    for (const f of [...template.matchAll(/\$\{!?(\w+)/g)].map((m) => m[1])) assert.ok(f in fields, 'template field ' + f);
    for (const src of [widget.data, ...widget.icons.map((i) => i.src), ...widget.screenshots.map((s) => s.src), ...manifest.icons.map((i) => i.src)]) {
        readFileSync(new URL('../' + src, import.meta.url));
    }
});

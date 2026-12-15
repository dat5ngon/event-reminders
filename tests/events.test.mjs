import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../lunar.js';
import '../events.js';
import '../ics.js';

const C = globalThis.LunarCal;
const E = globalThis.LunarEvents;
const I = globalThis.LunarIcs;

const jd = (y, m, d) => C.jdFromDate(d, m, y);
const yearRange = (y0, y1) => [jd(y0, 1, 1), jd(y1, 12, 31)];
const onlyPersonal = (events) => {
    const s = E.defaultSettings();
    s.show = { personal: true, festival: false, holiday: false, term: false, monthly: false };
    return { settings: s, events };
};
const ev = (fields) => E.sanitizeEvent({ id: 'e1', title: 'Event', ...fields });

test('built-ins for 2026: Tết, Giao thừa, Hùng Vương, Thanh Minh; festivals replace the monthly full moon', () => {
    const occ = E.occurrences({ settings: E.defaultSettings(), events: [] }, ...yearRange(2026, 2026));
    const on = (s) => occ.filter((o) => E.ymd(o.date) === s).map((o) => o.title);
    assert.deepEqual(on('20260217'), ['Tết Nguyên Đán']);
    assert.deepEqual(on('20260216'), ['Giao thừa']);
    assert.deepEqual(on('20260426'), ['Giỗ Tổ Hùng Vương']);
    assert.deepEqual(on('20260405'), ['Tiết Thanh Minh']);
    assert.deepEqual(on('20260303'), ['Tết Nguyên Tiêu (Rằm tháng Giêng)']);
    assert.equal(new Set(occ.map((o) => o.uid)).size, occ.length, 'UIDs are unique');
});

test('a short range returns only its days, sorted', () => {
    const occ = E.occurrences({ settings: E.defaultSettings(), events: [] }, jd(2026, 2, 14), jd(2026, 2, 20));
    assert.deepEqual(occ.map((o) => E.ymd(o.date)), ['20260216', '20260217', '20260218', '20260219']);
});

test('monthly days include leap months (2025 has leap month 6)', () => {
    const s = E.defaultSettings();
    s.show = { personal: false, festival: false, holiday: false, term: false, monthly: true };
    const titles = E.occurrences({ settings: s, events: [] }, ...yearRange(2025, 2025)).map((o) => o.title);
    assert.ok(titles.includes('Mùng 1 tháng 6 nhuận'));
    assert.ok(titles.includes('Rằm tháng 6 nhuận'));
    assert.ok(titles.includes('Rằm tháng Chạp'));
});

test('English titles', () => {
    const s = E.defaultSettings();
    s.language = 'en';
    const occ = E.occurrences({ settings: s, events: [] }, ...yearRange(2026, 2026));
    assert.ok(occ.some((o) => o.title === 'Lunar New Year (Tết)' && E.ymd(o.date) === '20260217'));
    assert.ok(occ.some((o) => o.title === 'Full moon, month 2'));
});

test('lunar anniversary falls on the converted date each year', () => {
    const occ = E.occurrences(onlyPersonal([ev({ calendar: 'lunar', month: 3, day: 10 })]), ...yearRange(2024, 2026));
    assert.deepEqual(occ.map((o) => E.ymd(o.date)), ['20240418', '20250407', '20260426']);
    assert.equal(occ[0].eventId, 'e1');
});

test('lunar months 11 and 12 land in the next solar year', () => {
    // Lunar 20/12 of year 2025 is in early 2026
    const occ = E.occurrences(onlyPersonal([ev({ calendar: 'lunar', month: 12, day: 20 })]), ...yearRange(2026, 2026));
    const expected = C.lunarToSolar({ year: 2025, month: 12, day: 20, leap: false });
    assert.ok(occ.some((o) => E.ymd(o.date) === E.ymd(expected)));
});

test('lunar day 30 falls back to day 29 in a 29-day month', () => {
    let short = null;
    for (let j = jd(2026, 3, 1); j < jd(2026, 12, 1) && !short; j++) {
        const t = C.jdToLunar(j);
        if (t.day === 29 && C.jdToLunar(j + 1).day === 1 && !t.leap) short = t;
    }
    assert.ok(short, '2026 has a 29-day month');
    const occ = E.occurrences(onlyPersonal([ev({ calendar: 'lunar', month: short.month, day: 30 })]), ...yearRange(2026, 2026));
    const expected = C.lunarToSolar({ year: short.year, month: short.month, day: 29, leap: false });
    assert.ok(occ.some((o) => E.ymd(o.date) === E.ymd(expected)));
});

test('alsoInLeapMonth adds the leap-month occurrence', () => {
    const base = { calendar: 'lunar', month: 6, day: 5 };
    assert.equal(E.occurrences(onlyPersonal([ev(base)]), ...yearRange(2025, 2025)).length, 1);
    assert.equal(E.occurrences(onlyPersonal([ev({ ...base, alsoInLeapMonth: true })]), ...yearRange(2025, 2025)).length, 2);
    assert.equal(E.occurrences(onlyPersonal([ev({ ...base, alsoInLeapMonth: true })]), ...yearRange(2026, 2026)).length, 1);
});

test('solar Feb 29 moves to Feb 28 in common years', () => {
    const occ = E.occurrences(onlyPersonal([ev({ calendar: 'solar', month: 2, day: 29 })]), ...yearRange(2027, 2028));
    assert.deepEqual(occ.map((o) => E.ymd(o.date)), ['20270228', '20280229']);
});

test('nextOccurrence finds the coming date', () => {
    const next = E.nextOccurrence(ev({ calendar: 'lunar', month: 3, day: 10 }), jd(2026, 4, 27));
    assert.equal(E.ymd(next.date), '20270416');
    assert.deepEqual(next.lunar, { year: 2027, month: 3, day: 10, leap: false });
});

test('sanitizeEvent rejects bad input', () => {
    const ok = { id: 'a', title: 'A', calendar: 'solar', month: 1, day: 1 };
    assert.ok(E.sanitizeEvent(ok));
    for (const bad of [
        null, 'x', { ...ok, id: 'has space' }, { ...ok, title: '  ' }, { ...ok, title: 'x'.repeat(201) },
        { ...ok, calendar: 'moon' }, { ...ok, month: 13 }, { ...ok, day: 0 }, { ...ok, day: 1.5 },
        { ...ok, month: 2, day: 30 }, { ...ok, month: 4, day: 31 }, { ...ok, calendar: 'lunar', day: 31 }
    ]) {
        assert.equal(E.sanitizeEvent(bad), null, JSON.stringify(bad));
    }
    assert.equal(E.sanitizeEvent({ ...ok, calendar: 'solar', alsoInLeapMonth: true }).alsoInLeapMonth, false);
    assert.ok(E.sanitizeEvent({ ...ok, month: 2, day: 29 }));
});

test('sanitizeData keeps valid events, drops bad and duplicate ones, and fills defaults', () => {
    const ok = { id: 'a', title: 'A', calendar: 'solar', month: 1, day: 1 };
    const { data, dropped } = E.sanitizeData({ settings: { language: 'fr', show: { monthly: false, bogus: true } }, events: [ok, ok, { id: 'b' }] });
    assert.equal(data.events.length, 1);
    assert.equal(dropped, 2);
    assert.equal(data.settings.language, 'vi');
    assert.equal(data.settings.show.monthly, false);
    assert.equal(data.settings.show.festival, true);
    assert.deepEqual(E.sanitizeData(null).data.events, []);
});

test('ICS: escaping, folding, CRLF, all-day dates, no alarms', () => {
    assert.equal(I.escapeText('a\\b;c,d\ne'), 'a\\\\b\\;c\\,d\\ne');
    const long = 'SUMMARY:' + 'Giỗ Tổ Hùng Vương '.repeat(10);
    const parts = I.foldLine(long).split('\r\n');
    for (const p of parts) assert.ok(Buffer.byteLength(p, 'utf8') <= 75);
    assert.equal(parts.map((p, i) => (i ? p.slice(1) : p)).join(''), long);

    const e = E.sanitizeEvent({ id: 'gio', title: 'Giỗ ông; bà, cụ', calendar: 'lunar', month: 3, day: 10, notes: 'Mang hoa' });
    const occ = E.occurrences(onlyPersonal([e]), ...yearRange(2026, 2026));
    const ics = I.buildCalendar(occ, { name: 'Lịch', language: 'vi', now: new Date(Date.UTC(2026, 11, 15, 1, 2, 3)) });
    assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
    assert.ok(!/[^\r]\n/.test(ics), 'every newline is CRLF');
    for (const line of [
        'UID:personal-gio-20260426@event-reminders', 'DTSTAMP:20261215T010203Z', 'DTSTART;VALUE=DATE:20260426',
        'DTEND;VALUE=DATE:20260427', 'SUMMARY:Giỗ ông\\; bà\\, cụ', 'DESCRIPTION:Âm lịch 10/3 năm Bính Ngọ\\nMang hoa'
    ]) {
        assert.ok(ics.includes('\r\n' + line + '\r\n'), line);
    }
    assert.ok(!ics.includes('VALARM'));
    assert.ok(!ics.includes('REFRESH-INTERVAL'));
    assert.ok(I.buildCalendar([], { name: 'x', language: 'vi', now: new Date(), refreshHours: 24 }).includes('REFRESH-INTERVAL;VALUE=DURATION:PT24H'));
});

test('ICS: a repeating entry gets RRULE after DTEND and only its notes as description', () => {
    const show = { personal: true, festival: false, holiday: false, term: false, monthly: false };
    const now = new Date(Date.UTC(2026, 11, 15));
    const build = (event) => I.buildCalendar(E.exportEntries({ settings: { language: 'vi', show }, events: [event] }, ...yearRange(2026, 2036)), { name: 'x', language: 'vi', now });
    const ics = build(E.sanitizeEvent({ id: 'gym', title: 'Gym', repeat: 'weekly', weekday: 4, startDate: '2026-12-14', notes: 'Bring shoes' }));
    assert.ok(ics.includes('\r\nUID:personal-gym-series@event-reminders\r\nDTSTAMP:20261215T000000Z\r\nDTSTART;VALUE=DATE:20261218\r\nDTEND;VALUE=DATE:20261219\r\nRRULE:FREQ=WEEKLY;BYDAY=FR\r\nSUMMARY:Gym\r\nDESCRIPTION:Bring shoes\r\n'));
    assert.equal(ics.match(/BEGIN:VEVENT/g).length, 1);
    const noNotes = build(E.sanitizeEvent({ id: 'r', title: 'Rent', repeat: 'monthly', calendar: 'solar', day: 1 }));
    assert.ok(!noNotes.includes('DESCRIPTION:'), 'no empty DESCRIPTION line');
});

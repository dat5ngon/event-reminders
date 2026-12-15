import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../lunar.js';
import '../events.js';

const C = globalThis.LunarCal;
const E = globalThis.LunarEvents;

const jd = (y, m, d) => C.jdFromDate(d, m, y);
const onlyPersonal = (events) => {
    const s = E.defaultSettings();
    s.show = { personal: true, festival: false, holiday: false, term: false, monthly: false };
    return { settings: s, events };
};
const ev = (fields) => E.sanitizeEvent({ id: 'e1', title: 'Event', ...fields });
const dates = (event, from, to) => E.occurrences(onlyPersonal([event]), from, to).map((o) => E.ymd(o.date));

test('events without "repeat" are yearly (data saved before repeats existed)', () => {
    const e = ev({ calendar: 'lunar', month: 3, day: 10 });
    assert.equal(e.repeat, 'yearly');
    assert.deepEqual(dates(e, jd(2026, 1, 1), jd(2026, 12, 31)), ['20260426']);
});

test('weekly repeats on the weekday (0 = Monday)', () => {
    const tuesday = ev({ repeat: 'weekly', weekday: 1 });
    assert.deepEqual(tuesday, { id: 'e1', title: 'Event', repeat: 'weekly', calendar: 'solar', weekday: 1, notes: '' });
    assert.deepEqual(dates(tuesday, jd(2026, 12, 1), jd(2026, 12, 31)), ['20261201', '20261208', '20261215', '20261222', '20261229']);
    assert.deepEqual(dates(ev({ repeat: 'weekly', weekday: 6 }), jd(2026, 12, 14), jd(2026, 12, 20)), ['20261220']);
});

test('monthly solar: day 31 falls back to the last day of shorter months', () => {
    const e = ev({ repeat: 'monthly', calendar: 'solar', day: 31 });
    assert.deepEqual(dates(e, jd(2027, 1, 1), jd(2027, 4, 30)), ['20270131', '20270228', '20270331', '20270430']);
    assert.deepEqual(dates(ev({ repeat: 'monthly', calendar: 'solar', day: 29 }), jd(2028, 2, 1), jd(2028, 2, 29)), ['20280229']);
});

test('monthly lunar: every lunar month, leap months included, day 30 falls back to 29', () => {
    const e = ev({ repeat: 'monthly', calendar: 'lunar', day: 15 });
    const in2025 = dates(e, jd(2025, 1, 1), jd(2025, 12, 31));
    // 2025 has a leap 6th month, so 13 full moons fall inside lunar year 2025 (12 or 13 in the solar year)
    const leapFullMoon = C.lunarToSolar({ year: 2025, month: 6, day: 15, leap: true });
    assert.ok(in2025.includes(E.ymd(leapFullMoon)));
    for (const s of in2025) {
        const l = C.solarToLunar({ year: +s.slice(0, 4), month: +s.slice(4, 6), day: +s.slice(6) });
        assert.equal(l.day, 15);
    }
    const thirty = dates(ev({ repeat: 'monthly', calendar: 'lunar', day: 30 }), jd(2026, 1, 1), jd(2026, 12, 31));
    const lunarMonthsIn2026 = dates(ev({ repeat: 'monthly', calendar: 'lunar', day: 1 }), jd(2026, 1, 1), jd(2026, 12, 31)).length;
    assert.ok(thirty.length >= lunarMonthsIn2026 - 1, 'one date per lunar month');
    for (const s of thirty) {
        const day = jd(+s.slice(0, 4), +s.slice(4, 6), +s.slice(6));
        assert.equal(C.jdToLunar(day + 1).day, 1, 'falls on the last day of its lunar month');
    }
});

test('once: solar and lunar dates, leap month only when the year has it', () => {
    assert.deepEqual(dates(ev({ repeat: 'once', calendar: 'solar', year: 2027, month: 3, day: 8 }), jd(2026, 1, 1), jd(2030, 12, 31)), ['20270308']);
    assert.deepEqual(dates(ev({ repeat: 'once', calendar: 'lunar', year: 2027, month: 1, day: 1 }), jd(2026, 1, 1), jd(2030, 12, 31)), ['20270206']);
    const leap = ev({ repeat: 'once', calendar: 'lunar', year: 2025, month: 6, day: 1, leap: true });
    assert.deepEqual(C.solarToLunar(C.jdToDate(E.onceJd(leap))), { year: 2025, month: 6, day: 1, leap: true });
    assert.equal(ev({ repeat: 'once', calendar: 'lunar', year: 2026, month: 6, day: 1, leap: true }), null, '2026 has no leap 6th month');
    assert.equal(ev({ repeat: 'once', calendar: 'solar', year: 2027, month: 2, day: 29 }), null);
    assert.ok(ev({ repeat: 'once', calendar: 'solar', year: 2028, month: 2, day: 29 }));
    assert.equal(ev({ repeat: 'once', calendar: 'lunar', year: 2026, month: 1, day: 1 }).leap, false);
});

test('once: lunar day 30 only in a 30-day month', () => {
    for (let m = 1; m <= 12; m++) {
        const len = E.lunarMonthLength(2026, m, false);
        assert.ok(len === 29 || len === 30);
        assert.equal(Boolean(ev({ repeat: 'once', calendar: 'lunar', year: 2026, month: m, day: 30 })), len === 30, 'month ' + m);
    }
    assert.equal(E.lunarMonthLength(2026, 6, true), 0);
});

test('nextOccurrence and occursOn for each repeat', () => {
    const today = jd(2026, 12, 15);
    assert.equal(E.ymd(E.nextOccurrence(ev({ repeat: 'weekly', weekday: 4 }), today).date), '20261218');
    assert.equal(E.ymd(E.nextOccurrence(ev({ repeat: 'monthly', calendar: 'solar', day: 1 }), today).date), '20270101');
    assert.equal(E.nextOccurrence(ev({ repeat: 'once', calendar: 'solar', year: 2026, month: 12, day: 1 }), today), null, 'past one-time event');
    assert.ok(E.occursOn(ev({ repeat: 'weekly', weekday: 1 }), today));
    assert.ok(!E.occursOn(ev({ repeat: 'weekly', weekday: 2 }), today));
});

test('start and end dates limit repeating events', () => {
    const weekly = ev({ repeat: 'weekly', weekday: 1, startDate: '2026-12-08', endDate: '2026-12-22' });
    assert.deepEqual(dates(weekly, jd(2026, 12, 1), jd(2026, 12, 31)), ['20261208', '20261215', '20261222']);
    const monthly = ev({ repeat: 'monthly', calendar: 'lunar', day: 1, startDate: '2027-01-01' });
    assert.ok(dates(monthly, jd(2026, 1, 1), jd(2027, 3, 31)).every((s) => s >= '20270101'));
    const yearly = ev({ repeat: 'yearly', calendar: 'lunar', month: 3, day: 10, endDate: '2026-12-31' });
    assert.deepEqual(dates(yearly, jd(2025, 1, 1), jd(2028, 12, 31)), ['20250407', '20260426']);
});

test('nextOccurrence honours start dates far ahead and ended events', () => {
    const today = jd(2026, 12, 15);
    const later = ev({ repeat: 'weekly', weekday: 0, startDate: '2029-01-01' });
    assert.equal(E.ymd(E.nextOccurrence(later, today).date), '20290101');
    assert.equal(E.nextOccurrence(ev({ repeat: 'weekly', weekday: 0, endDate: '2026-12-01' }), today), null);
});

test('start/end validation: real dates, end not before start, empty means none, ignored for once', () => {
    assert.equal(ev({ repeat: 'weekly', weekday: 0, startDate: '2026-02-30' }), null);
    assert.equal(ev({ repeat: 'weekly', weekday: 0, startDate: '26-01-01' }), null);
    assert.equal(ev({ repeat: 'weekly', weekday: 0, startDate: '2026-05-01', endDate: '2026-04-30' }), null);
    assert.ok(ev({ repeat: 'weekly', weekday: 0, startDate: '2026-05-01', endDate: '2026-05-01' }));
    assert.deepEqual(Object.keys(ev({ repeat: 'weekly', weekday: 0, startDate: '', endDate: '' })), ['id', 'title', 'repeat', 'calendar', 'weekday', 'notes']);
    assert.ok(!('startDate' in ev({ repeat: 'once', calendar: 'solar', year: 2027, month: 1, day: 2, startDate: '2026-01-01' })));
});

// Rule strings and DTSTARTs below were cross-checked with python-dateutil: expanding each RRULE from its
// DTSTART gave exactly the dates the app shows for 2026-2036.
test('rruleFor: weekly and solar repeats, matching the app (day 29-31 -> month end, Feb 29 -> Feb 28)', () => {
    const r = (fields) => E.rruleFor(ev(fields));
    assert.equal(r({ repeat: 'weekly', weekday: 0 }), 'FREQ=WEEKLY;BYDAY=MO');
    assert.equal(r({ repeat: 'weekly', weekday: 6, endDate: '2027-03-01' }), 'FREQ=WEEKLY;BYDAY=SU;UNTIL=20270301');
    assert.equal(r({ repeat: 'monthly', calendar: 'solar', day: 15 }), 'FREQ=MONTHLY;BYMONTHDAY=15');
    assert.equal(r({ repeat: 'monthly', calendar: 'solar', day: 28 }), 'FREQ=MONTHLY;BYMONTHDAY=28');
    assert.equal(r({ repeat: 'monthly', calendar: 'solar', day: 30 }), 'FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1');
    assert.equal(r({ repeat: 'monthly', calendar: 'solar', day: 31 }), 'FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
    assert.equal(r({ repeat: 'yearly', calendar: 'solar', month: 2, day: 29 }), 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1');
    assert.equal(r({ repeat: 'yearly', calendar: 'solar', month: 6, day: 20, endDate: '2030-06-20' }), 'FREQ=YEARLY;BYMONTH=6;BYMONTHDAY=20;UNTIL=20300620');
    assert.equal(r({ repeat: 'yearly', calendar: 'lunar', month: 3, day: 10 }), null);
    assert.equal(r({ repeat: 'monthly', calendar: 'lunar', day: 1 }), null);
    assert.equal(r({ repeat: 'once', calendar: 'solar', year: 2027, month: 1, day: 1 }), null);
});

test('exportEntries: one series per solar/weekly repeat, lunar and one-time events day by day', () => {
    const show = { personal: true, festival: false, holiday: false, term: false, monthly: false };
    const events = [
        ev({ id: 'w', repeat: 'weekly', weekday: 6, startDate: '2026-12-08', endDate: '2027-03-01' }),
        ev({ id: 'm', repeat: 'monthly', calendar: 'solar', day: 31, startDate: '2027-02-10' }),
        ev({ id: 'l', repeat: 'yearly', calendar: 'lunar', month: 3, day: 10 }),
        ev({ id: 'o', repeat: 'once', calendar: 'solar', year: 2027, month: 3, day: 8 }),
        ev({ id: 'ended', repeat: 'weekly', weekday: 0, endDate: '2025-12-31' })
    ];
    const entries = E.exportEntries({ settings: { language: 'vi', show }, events }, jd(2026, 1, 1), jd(2036, 12, 31));
    const series = entries.filter((o) => o.rrule).map((o) => o.uid + ' ' + E.isoDate(o.date) + ' ' + o.rrule);
    assert.deepEqual(series.sort(), [
        'personal-m-series 2027-02-28 FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1',
        'personal-w-series 2026-12-13 FREQ=WEEKLY;BYDAY=SU;UNTIL=20270301'
    ]);
    assert.equal(entries.filter((o) => o.uid.startsWith('personal-l-')).length, 11, 'lunar yearly: one entry per year 2026-2036');
    assert.deepEqual(entries.filter((o) => o.uid.startsWith('personal-o-')).map((o) => E.isoDate(o.date)), ['2027-03-08']);
    assert.ok(!entries.some((o) => o.uid.startsWith('personal-ended')), 'ended series is left out');

    // Built-ins follow the show settings and stay day by day
    const withBuiltIns = E.exportEntries({ settings: { language: 'vi', show: { ...show, holiday: true } }, events: [] }, jd(2026, 1, 1), jd(2026, 12, 31));
    assert.ok(withBuiltIns.length >= 9 && withBuiltIns.every((o) => !o.rrule && o.category === 'holiday'));
});

test('sanitizeEvent keeps only the fields each repeat uses and rejects bad repeats', () => {
    assert.deepEqual(Object.keys(ev({ repeat: 'monthly', calendar: 'lunar', day: 5, month: 9, year: 2000 })), ['id', 'title', 'repeat', 'calendar', 'day', 'notes']);
    assert.deepEqual(Object.keys(ev({ repeat: 'once', calendar: 'solar', year: 2027, month: 1, day: 2 })), ['id', 'title', 'repeat', 'calendar', 'year', 'month', 'day', 'leap', 'notes']);
    for (const bad of [
        { repeat: 'daily', calendar: 'solar', month: 1, day: 1 },
        { repeat: 'weekly', weekday: 7 },
        { repeat: 'weekly' },
        { repeat: 'monthly', calendar: 'solar', day: 32 },
        { repeat: 'monthly', calendar: 'lunar', day: 31 },
        { repeat: 'once', calendar: 'solar', month: 1, day: 1 },
        { repeat: 'once', calendar: 'solar', year: 2200, month: 1, day: 1 }
    ]) {
        assert.equal(ev(bad), null, JSON.stringify(bad));
    }
});

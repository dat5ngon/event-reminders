import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../lunar.js';
import '../events.js';
import '../ics.js';
import '../ics-import.js';

const C = globalThis.LunarCal;
const E = globalThis.LunarEvents;
const I = globalThis.LunarIcs;
const R = globalThis.LunarIcsImport;
const crlf = (lines) => lines.join('\r\n') + '\r\n';
const byTitle = (result, title) => result.candidates.find((c) => c.title === title);
const fields = (c) => R.currentFields(c);

// Shaped like a Google Calendar export: time zone block, all-day yearly event, timed weekly series,
// UTC one-off, escaped text, a folded line, an alarm, a cancelled event and a changed instance
const GOOGLE = crlf([
    'BEGIN:VCALENDAR', 'PRODID:-//Google Inc//Google Calendar 70.9054//EN', 'VERSION:2.0', 'CALSCALE:GREGORIAN',
    'X-WR-TIMEZONE:Asia/Ho_Chi_Minh',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Ho_Chi_Minh', 'BEGIN:STANDARD', 'TZOFFSETFROM:+0700', 'TZOFFSETTO:+0700', 'DTSTART:19700101T000000', 'END:STANDARD', 'END:VTIMEZONE',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20150424', 'DTEND;VALUE=DATE:20150425', 'RRULE:FREQ=YEARLY', 'UID:gio@google.com',
    'SUMMARY:Giỗ ông nội', 'DESCRIPTION:Mang hoa\\, nhang\\nNhà bác Hai',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:This is an event reminder', 'TRIGGER:-P0DT15H0M0S', 'END:VALARM', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;TZID=Asia/Ho_Chi_Minh:20261216T090000', 'DTEND;TZID=Asia/Ho_Chi_Minh:20261216T100000',
    'RRULE:FREQ=WEEKLY;BYDAY=WE;UNTIL=20270630T165959Z', 'UID:meeting@google.com', 'SUMMARY:Họp gia đình', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART:20261220T020000Z', 'DTEND:20261220T030000Z', 'UID:dentist@google.com', 'SUMMARY:Khám răng', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270131', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=31', 'UID:rent@google.com', 'SUMMARY:Trả tiền nhà', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270112', 'RRULE:FREQ=MONTHLY;BYDAY=2TU', 'UID:second@google.com', 'SUMMARY:Second Tuesday', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270105', 'RRULE:FREQ=WEEKLY;INTERVAL=2', 'UID:fortnight@google.com', 'SUMMARY:Every other week', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270101', 'RRULE:FREQ=YEARLY;COUNT=3', 'UID:count@google.com', 'SUMMARY:Three times', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270301', 'STATUS:CANCELLED', 'UID:cancel@google.com', 'SUMMARY:Cancelled', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270108', 'RECURRENCE-ID;VALUE=DATE:20270106', 'UID:meeting@google.com', 'SUMMARY:Moved instance', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270910', 'UID:folded@google.com',
    'SUMMARY:A very long title that the exporter folded onto a second line because it is longer t', ' han 75 octets', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270231', 'UID:bad@google.com', 'SUMMARY:Not a real date', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270401', 'UID:untitled@google.com', 'END:VEVENT',
    'END:VCALENDAR'
]);

test('Google-style export: rules, time zones, escaping, folding and skipped entries', () => {
    const result = R.readIcs(GOOGLE, []);
    assert.deepEqual(result.skipped, { builtIn: 0, cancelled: 1, changedInstance: 1, invalid: 2, overLimit: 0 });

    // A "Giỗ" entered on its 2015 solar date becomes that day's lunar date, every year
    const gio = byTitle(result, 'Giỗ ông nội');
    const lunar2015 = C.solarToLunar({ year: 2015, month: 4, day: 24 });
    assert.equal(gio.useLunar, true);
    assert.equal(gio.suggestedLunar, true);
    assert.deepEqual(fields(gio), { repeat: 'yearly', calendar: 'lunar', month: lunar2015.month, day: lunar2015.day, alsoInLeapMonth: false });
    assert.deepEqual(gio.solar, { repeat: 'yearly', calendar: 'solar', month: 4, day: 24 });
    assert.equal(gio.notes, 'Mang hoa, nhang\nNhà bác Hai');
    assert.equal(gio.include, true);

    // Timed weekly series: date of the TZID time, UNTIL as end date, start from the file, not ticked (timed)
    const meeting = byTitle(result, 'Họp gia đình');
    assert.deepEqual(fields(meeting), { repeat: 'weekly', weekday: 2, startDate: '2026-12-16', endDate: '2027-06-30' });
    assert.equal(meeting.lunar, null, 'weekly has no lunar form');
    assert.equal(meeting.include, true, 'repeating timed entries are ticked');

    const dentist = byTitle(result, 'Khám răng');
    assert.equal(dentist.include, false, 'timed one-off entries are not ticked');
    assert.equal(fields(dentist).repeat, 'once');

    assert.deepEqual(fields(byTitle(result, 'Trả tiền nhà')), { repeat: 'monthly', calendar: 'solar', day: 31, startDate: '2027-01-31' });
    for (const title of ['Second Tuesday', 'Every other week', 'Three times']) {
        const c = byTitle(result, title);
        assert.equal(c.unsupported, true, title);
        assert.equal(fields(c).repeat, 'once', title);
    }
    assert.ok(byTitle(result, 'A very long title that the exporter folded onto a second line because it is longer than 75 octets'));
    // All-day entries are listed first
    assert.equal(result.candidates[result.candidates.length - 1].allDay, false);
});

test('Outlook and iPhone shapes: parameters on SUMMARY, explicit BYMONTH/BYMONTHDAY, INTERVAL=1', () => {
    const text = crlf([
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Microsoft Corporation//Outlook 16.0 MIMEDIR//EN',
        'BEGIN:VEVENT', 'CLASS:PUBLIC', 'DTSTART;VALUE=DATE:20260620', 'DTEND;VALUE=DATE:20260621',
        'RRULE:FREQ=YEARLY;BYMONTHDAY=20;BYMONTH=6', 'SUMMARY;LANGUAGE=vi:Sinh nhật mẹ', 'X-MICROSOFT-CDO-ALLDAYEVENT:TRUE', 'UID:040000008200E00074C5B7101A82E008', 'END:VEVENT',
        'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261224', 'RRULE:FREQ=YEARLY;INTERVAL=1', 'SUMMARY:Noel nhà ngoại', 'UID:5A1C@icloud.com', 'END:VEVENT',
        'END:VCALENDAR'
    ]);
    const result = R.readIcs(text, []);
    assert.deepEqual(fields(byTitle(result, 'Sinh nhật mẹ')), { repeat: 'yearly', calendar: 'solar', month: 6, day: 20 });
    assert.equal(byTitle(result, 'Sinh nhật mẹ').useLunar, false);
    // A yearly series whose first date is still ahead keeps it as start date
    assert.deepEqual(fields(byTitle(result, 'Noel nhà ngoại')), { repeat: 'yearly', calendar: 'solar', month: 12, day: 24, startDate: '2026-12-24' });
});

test('mapRule handles this app\'s month-end forms and rejects what the app cannot repeat', () => {
    const jd = (y, m, d) => C.jdFromDate(d, m, y);
    assert.deepEqual(R.mapRule({ FREQ: 'MONTHLY', BYMONTHDAY: '28,29,30,31', BYSETPOS: '-1' }, jd(2027, 1, 31)), { repeat: 'monthly', day: 31 });
    assert.deepEqual(R.mapRule({ FREQ: 'YEARLY', BYMONTH: '2', BYMONTHDAY: '-1' }, jd(2028, 2, 29)), { repeat: 'yearly', month: 2, day: 29 });
    assert.equal(R.mapRule({ FREQ: 'WEEKLY', BYDAY: 'MO,WE' }, jd(2026, 12, 14)), null);
    assert.equal(R.mapRule({ FREQ: 'WEEKLY', BYDAY: 'TU' }, jd(2026, 12, 14)), null, 'BYDAY must be the start weekday');
    assert.equal(R.mapRule({ FREQ: 'DAILY' }, jd(2026, 12, 14)), null);
});

test('round trip through this app\'s own export restores the events', () => {
    const originals = [
        { id: 'gio', title: 'Giỗ bà', repeat: 'yearly', calendar: 'lunar', month: 11, day: 16, notes: 'Mang hoa' },
        { id: 'ram', title: 'Đi chùa', repeat: 'monthly', calendar: 'lunar', day: 15 },
        { id: 'gym', title: 'Gym', repeat: 'weekly', weekday: 4, endDate: '2027-06-30' },
        { id: 'rent', title: 'Rent', repeat: 'monthly', calendar: 'solar', day: 31 },
        { id: 'sn', title: 'Sinh nhật mẹ', repeat: 'yearly', calendar: 'solar', month: 6, day: 20 },
        { id: 'trip', title: 'Trip', repeat: 'once', calendar: 'solar', year: 2027, month: 3, day: 8 }
    ].map((e) => E.sanitizeEvent(e));
    const settings = { language: 'vi', show: { personal: true, festival: true, holiday: true, term: true, monthly: true } };
    const entries = E.exportEntries({ settings, events: originals }, C.jdFromDate(1, 1, 2026), C.jdFromDate(31, 12, 2036));
    const ics = I.buildCalendar(entries, { name: 'x', language: 'vi', now: new Date(Date.UTC(2026, 11, 15)) });
    const result = R.readIcs(ics, []);
    assert.ok(result.skipped.builtIn > 100, 'built-in dates are skipped');
    assert.equal(result.candidates.length, originals.length);
    const keys = ['repeat', 'calendar', 'day', 'month', 'year', 'weekday', 'endDate'];
    for (const original of originals) {
        const c = byTitle(result, original.title);
        assert.ok(c, original.title);
        // Compare as saved: the import stores candidates through sanitizeEvent too
        const got = E.sanitizeEvent({ id: original.id, title: c.title, notes: c.notes, ...fields(c) });
        for (const k of keys) assert.equal(got[k], original[k], original.title + ' ' + k);
        assert.equal(c.notes, original.notes, original.title + ' notes');
    }
});

test('duplicates are found, unticked, and re-checked when the Âm lịch switch changes', () => {
    const lunar2015 = C.solarToLunar({ year: 2015, month: 4, day: 24 });
    const existing = [E.sanitizeEvent({ id: 'x', title: '  giỗ ông NỘI ', repeat: 'yearly', calendar: 'lunar', month: lunar2015.month, day: lunar2015.day })];
    const result = R.readIcs(GOOGLE, existing);
    const gio = byTitle(result, 'Giỗ ông nội');
    assert.equal(gio.duplicate, true);
    assert.equal(gio.include, false);
    R.setLunar(gio, false, existing);
    assert.equal(gio.duplicate, false, 'as a solar date it is a different event');
    assert.equal(gio.include, true);
    R.setLunar(gio, true, existing);
    assert.equal(gio.duplicate, true);
});

test('a solar duplicate is found although the saved event has default fields the file lacks', () => {
    const text = crlf(['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:19900620', 'RRULE:FREQ=YEARLY', 'SUMMARY:Sinh nhật mẹ', 'END:VEVENT',
        'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261216', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Gym', 'END:VEVENT', 'END:VCALENDAR']);
    const existing = [
        E.sanitizeEvent({ id: 'a', title: 'Sinh nhật mẹ', repeat: 'yearly', calendar: 'solar', month: 6, day: 20 }),
        E.sanitizeEvent({ id: 'b', title: 'Gym', repeat: 'weekly', weekday: 2 })
    ];
    const result = R.readIcs(text, existing);
    assert.equal(byTitle(result, 'Sinh nhật mẹ').duplicate, true);
    assert.equal(byTitle(result, 'Sinh nhật mẹ').include, false);
    assert.equal(byTitle(result, 'Gym').duplicate, true, 'weekly: calendar default and start date do not matter');
});

test('every candidate passes the app\'s validation as switched either way', () => {
    const result = R.readIcs(GOOGLE, []);
    for (const c of result.candidates) {
        for (const useLunar of [false, true]) {
            R.setLunar(c, useLunar, []);
            const event = E.sanitizeEvent({ id: 'imp', title: c.title, notes: c.notes, ...fields(c) });
            assert.ok(event, c.title + (useLunar ? ' lunar' : ' solar'));
        }
    }
});

test('at most 500 candidates; the rest are counted', () => {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0'];
    for (let i = 0; i < 600; i++) lines.push('BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270101', 'UID:n' + i, 'SUMMARY:Event ' + i, 'END:VEVENT');
    lines.push('END:VCALENDAR');
    const result = R.readIcs(crlf(lines), []);
    assert.equal(result.candidates.length, 500);
    assert.equal(result.skipped.overLimit, 100);
    assert.equal(result.total, 600);
});

test('LF-only files and files without events', () => {
    const lf = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20270101\nSUMMARY:LF only\nEND:VEVENT\nEND:VCALENDAR\n';
    assert.equal(R.readIcs(lf, []).candidates[0].title, 'LF only');
    assert.equal(R.readIcs('not a calendar', []).candidates.length, 0);
});

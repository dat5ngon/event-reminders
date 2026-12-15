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

const settings = (show) => ({ ...E.defaultSettings(), show: { ...E.defaultSettings().show, ...show } });
const GIO = { id: 'g', title: 'Giỗ ông nội', repeat: 'yearly', calendar: 'lunar', month: 11, day: 20 };

test('dueSoon lists today and tomorrow, built-ins included as shown', () => {
    // Lunar 15/11 (Rằm) is Wed 23/12/2026; lunar 20/11 is Mon 28/12/2026
    const data = { settings: settings({}), events: [GIO] };
    assert.deepEqual(E.dueSoon(data, C.jdFromDate(27, 12, 2026)), { today: [], tomorrow: ['Giỗ ông nội'] });
    assert.deepEqual(E.dueSoon(data, C.jdFromDate(28, 12, 2026)), { today: ['Giỗ ông nội'], tomorrow: [] });
    const rằm = E.dueSoon(data, C.jdFromDate(22, 12, 2026));
    assert.equal(rằm.today.length, 0);
    assert.equal(rằm.tomorrow.length, 1);
    assert.match(rằm.tomorrow[0], /Rằm/);
});

test('dueSoon follows the Show settings and lists a title once', () => {
    const data = { settings: settings({ monthly: false }), events: [GIO, { ...GIO, id: 'h' }] };
    assert.deepEqual(E.dueSoon(data, C.jdFromDate(22, 12, 2026)), { today: [], tomorrow: [] });
    assert.deepEqual(E.dueSoon(data, C.jdFromDate(28, 12, 2026)).today, ['Giỗ ông nội']);
});

function exportWith(alarms, includeBuiltIns) {
    const s = includeBuiltIns ? settings({}) : { language: 'vi', show: { personal: true, festival: false, holiday: false, term: false, monthly: false } };
    const events = [GIO, { id: 's', title: 'Sinh nhật mẹ', repeat: 'yearly', calendar: 'solar', month: 6, day: 20 }];
    const entries = E.exportEntries({ settings: s, events }, C.jdFromDate(1, 1, 2026), C.jdFromDate(31, 12, 2027));
    return I.buildCalendar(entries, { name: 'x', language: 'vi', now: new Date(Date.UTC(2026, 11, 15)), alarms });
}

test('export has no alarms by default', () => {
    assert.ok(!exportWith(undefined, false).includes('VALARM'));
    assert.ok(!exportWith(I.ALARMS.none, false).includes('VALARM'));
});

test('export alarms: 8:00 on the day and the day before, on personal events only', () => {
    const ics = exportWith(I.ALARMS.both, true);
    const events = ics.split('BEGIN:VEVENT').slice(1);
    const personal = events.filter((e) => e.includes('CATEGORIES:personal'));
    const builtIn = events.filter((e) => !e.includes('CATEGORIES:personal'));
    assert.ok(personal.length >= 3 && builtIn.length > 10);
    for (const e of personal) {
        assert.equal((e.match(/BEGIN:VALARM/g) || []).length, 2);
        assert.match(e, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:[^\r]+\r\nTRIGGER:-PT16H\r\nEND:VALARM/);
        assert.match(e, /TRIGGER:PT8H\r\nEND:VALARM\r\nEND:VEVENT/);
    }
    for (const e of builtIn) assert.ok(!e.includes('VALARM'));
    // The solar yearly series keeps its RRULE and gets the alarms too
    const series = personal.find((e) => e.includes('SUMMARY:Sinh nhật mẹ'));
    assert.match(series, /RRULE:FREQ=YEARLY/);
    assert.match(exportWith(I.ALARMS.sameDay, false), /TRIGGER:PT8H/);
    assert.ok(!exportWith(I.ALARMS.sameDay, false).includes('-PT16H'));
    assert.ok(!exportWith(I.ALARMS.dayBefore, false).includes('TRIGGER:PT8H'));
});

test('an export with alarms still imports back to the same events', () => {
    const result = R.readIcs(exportWith(I.ALARMS.both, false), []);
    const titles = result.candidates.map((c) => c.title).sort();
    assert.deepEqual(titles, ['Giỗ ông nội', 'Sinh nhật mẹ']);
    const gio = R.currentFields(result.candidates.find((c) => c.title === 'Giỗ ông nội'));
    assert.equal(gio.calendar, 'lunar');
    assert.equal(gio.month, 11);
    assert.equal(gio.day, 20);
});

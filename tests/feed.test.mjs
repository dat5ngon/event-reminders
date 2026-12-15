import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEEDS, buildFeed, feedWindow } from '../tools/build-holidays.mjs';

const C = globalThis.LunarCal;
const iso = (jd) => globalThis.LunarEvents.isoDate(C.jdToDate(jd));

test('feed window runs from the same month last year to the end of the same month 14 years ahead', () => {
    const dec = feedWindow(2026, 12);
    assert.equal(iso(dec.from), '2025-12-01');
    assert.equal(iso(dec.to), '2040-12-31');
    const jan = feedWindow(2027, 1);
    assert.equal(iso(jan.from), '2026-01-01');
    assert.equal(iso(jan.to), '2041-01-31');
    const feb = feedWindow(2027, 2);
    assert.equal(iso(feb.to), '2041-02-28');
});

test('next month adds the new month at the end and drops the oldest', () => {
    const now = buildFeed(FEEDS[0], 2026, 12).ics;
    const next = buildFeed(FEEDS[0], 2027, 1).ics;
    // Jan 2041 always has New Year's Day plus lunar 1st/15th, so any 204101 date marks the new month
    assert.ok(!now.includes('DTSTART;VALUE=DATE:204101'));
    assert.ok(next.includes('DTSTART;VALUE=DATE:204101'));
    assert.ok(now.includes('DTSTART;VALUE=DATE:202512'));
    assert.ok(!next.includes('DTSTART;VALUE=DATE:202512'));
});

test('rebuilding in the same month gives an identical file', () => {
    assert.equal(buildFeed(FEEDS[1], 2026, 12).ics, buildFeed(FEEDS[1], 2026, 12).ics);
});

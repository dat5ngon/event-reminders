// Builds the subscribable feeds holidays.ics (Vietnamese names) and holidays-en.ics (English names).
// Built-in dates only: lunar 1st/15th, festivals, solar holidays, Thanh Minh. No personal data.
// Rolling window: from the same month last year to the end of the same month 14 years ahead,
// so each monthly run drops the oldest month and adds a new one at the end.
// Usage: node tools/build-holidays.mjs [YYYY-MM]   (default: current UTC month)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import '../lunar.js';
import '../events.js';
import '../ics.js';

const C = globalThis.LunarCal;
const E = globalThis.LunarEvents;
const I = globalThis.LunarIcs;

export const MONTHS_BACK = 12;
export const YEARS_AHEAD = 14;

export const FEEDS = [
    { file: 'holidays.ics', language: 'vi', name: 'Âm lịch & Ngày lễ' },
    { file: 'holidays-en.ics', language: 'en', name: 'Lunar calendar & holidays (VN)' }
];

// Julian day range { from, to } of the feed built in the given month
export function feedWindow(year, month) {
    const startMonthIndex = year * 12 + (month - 1) - MONTHS_BACK;
    const from = C.jdFromDate(1, (startMonthIndex % 12) + 1, Math.floor(startMonthIndex / 12));
    const endYear = year + YEARS_AHEAD;
    const firstOfNext = month === 12 ? C.jdFromDate(1, 1, endYear + 1) : C.jdFromDate(1, month + 1, endYear);
    return { from, to: firstOfNext - 1 };
}

export function buildFeed(feed, year, month) {
    const settings = E.defaultSettings();
    settings.language = feed.language;
    settings.show.personal = false;
    const range = feedWindow(year, month);
    const occurrences = E.occurrences({ settings, events: [] }, range.from, range.to);
    // DTSTAMP fixed to the build month, so rebuilding within a month gives an identical file
    const stamp = new Date(Date.UTC(year, month - 1, 1));
    return { range, count: occurrences.length, ics: I.buildCalendar(occurrences, { name: feed.name, language: feed.language, now: stamp, refreshHours: 24 * 7 }) };
}

function parseMonthArg(arg) {
    if (!arg) {
        const now = new Date();
        return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
    }
    const match = /^(\d{4})-(\d{2})$/.exec(arg);
    if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) throw new Error('Expected YYYY-MM, got ' + arg);
    return { year: Number(match[1]), month: Number(match[2]) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const { year, month } = parseMonthArg(process.argv[2]);
    for (const feed of FEEDS) {
        const { range, count, ics } = buildFeed(feed, year, month);
        writeFileSync(fileURLToPath(new URL('../' + feed.file, import.meta.url)), ics);
        console.log(`${feed.file}: ${count} events, ${E.isoDate(C.jdToDate(range.from))} to ${E.isoDate(C.jdToDate(range.to))}`);
    }
}

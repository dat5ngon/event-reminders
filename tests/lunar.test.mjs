import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../lunar.js';

const C = globalThis.LunarCal;
const d = (year, month, day) => ({ year, month, day });
const lunar = (year, month, day, leap = false) => ({ year, month, day, leap });

test('Tết (lunar 1/1) matches published Vietnamese dates', () => {
    const tet = [
        [2000, 2, 5], [2010, 2, 14], [2019, 2, 5], [2020, 1, 25], [2021, 2, 12], [2022, 2, 1],
        [2023, 1, 22], [2024, 2, 10], [2025, 1, 29], [2026, 2, 17], [2027, 2, 6], [2028, 1, 26], [2029, 2, 13]
    ];
    for (const [y, m, day] of tet) {
        assert.deepEqual(C.lunarToSolar(lunar(y, 1, 1)), d(y, m, day), `Tết ${y}`);
        assert.deepEqual(C.solarToLunar(d(y, m, day)), lunar(y, 1, 1));
    }
});

test('UTC+7 gives the Vietnamese date where the Chinese calendar differs', () => {
    assert.deepEqual(C.lunarToSolar(lunar(1985, 1, 1)), d(1985, 1, 21));
    assert.deepEqual(C.lunarToSolar(lunar(1985, 1, 1), 8), d(1985, 2, 20));
    assert.deepEqual(C.lunarToSolar(lunar(2007, 1, 1)), d(2007, 2, 17));
    assert.deepEqual(C.lunarToSolar(lunar(2007, 1, 1), 8), d(2007, 2, 18));
    // New moon of Feb 2, 2030 is around 23:00 at UTC+7 but after midnight at UTC+8
    assert.deepEqual(C.lunarToSolar(lunar(2030, 1, 1)), d(2030, 2, 2));
    assert.deepEqual(C.lunarToSolar(lunar(2030, 1, 1), 8), d(2030, 2, 3));
});

test('no day 0 where the true new moon drifts from the mean month (2054, 2062)', () => {
    assert.ok(C.solarToLunar(d(2054, 5, 7)).day >= 1);
    assert.ok(C.solarToLunar(d(2062, 4, 9)).day >= 1);
});

test('festival dates', () => {
    assert.deepEqual(C.lunarToSolar(lunar(2024, 8, 15)), d(2024, 9, 17));
    assert.deepEqual(C.lunarToSolar(lunar(2025, 8, 15)), d(2025, 10, 6));
    assert.deepEqual(C.lunarToSolar(lunar(2025, 7, 15)), d(2025, 9, 6));
    assert.deepEqual(C.lunarToSolar(lunar(2025, 3, 10)), d(2025, 4, 7));
    assert.deepEqual(C.lunarToSolar(lunar(2026, 3, 10)), d(2026, 4, 26));
});

test('leap months', () => {
    assert.equal(C.leapMonthOf(2020), 4);
    assert.equal(C.leapMonthOf(2023), 2);
    assert.equal(C.leapMonthOf(2024), 0);
    assert.equal(C.leapMonthOf(2025), 6);
    assert.equal(C.leapMonthOf(2028), 5);
    assert.equal(C.lunarToSolar(lunar(2024, 6, 1, true)), null);
    assert.equal(C.lunarToSolar(lunar(2025, 5, 1, true)), null);
    const leap6 = C.lunarToSolar(lunar(2025, 6, 1, true));
    assert.deepEqual(C.solarToLunar(leap6), lunar(2025, 6, 1, true));
});

test('leapMonthOf agrees with day-by-day conversion, 1950-2100', () => {
    const seen = new Map();
    for (let jd = C.jdFromDate(1, 1, 1950); jd <= C.jdFromDate(31, 12, 2100); jd++) {
        const l = C.jdToLunar(jd);
        if (l.leap) seen.set(l.year, l.month);
    }
    for (let year = 1951; year <= 2099; year++) assert.equal(C.leapMonthOf(year), seen.get(year) ?? 0, `lunar year ${year}`);
});

test('solar -> lunar -> solar round trip for every day 1900-2100', () => {
    for (let jd = C.jdFromDate(1, 1, 1900); jd <= C.jdFromDate(31, 12, 2100); jd++) {
        const l = C.jdToLunar(jd);
        assert.ok(l.day >= 1 && l.day <= 30);
        assert.deepEqual(C.lunarToSolar(l), C.jdToDate(jd));
    }
});

test('Thanh Minh solar term and Can Chi names', () => {
    assert.deepEqual(C.solarTermDay(2024, 15, 4, 5), d(2024, 4, 4));
    assert.deepEqual(C.solarTermDay(2025, 15, 4, 5), d(2025, 4, 4));
    assert.equal(C.canChiYear(2024), 'Giáp Thìn');
    assert.equal(C.canChiYear(2025), 'Ất Tỵ');
    assert.equal(C.canChiYear(2026), 'Bính Ngọ');
});

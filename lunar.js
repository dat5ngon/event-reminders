// Lunar Reminders -- Vietnamese lunar calendar conversion (Ho Ngoc Duc's algorithm) at UTC+7.
// Vietnam and China (UTC+8) differ in some years, e.g. Tet 1985, 2007 and 2030.
// Exposes window.LunarCal (globalThis.LunarCal under Node for tests).

(function(root) {
    'use strict';

    var VN_TIMEZONE = 7;
    var MEAN_SYNODIC_MONTH = 29.530588853;
    var NEW_MOON_EPOCH = 2415021.076998695;

    function tzOrDefault(tz) {
        return tz === undefined ? VN_TIMEZONE : tz;
    }

    // Julian day number of a Gregorian (or pre-1582 Julian) date
    function jdFromDate(day, month, year) {
        var a = Math.floor((14 - month) / 12);
        var y = year + 4800 - a;
        var m = month + 12 * a - 3;
        var jd = day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
        if (jd < 2299161) {
            jd = day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
        }
        return jd;
    }

    function jdToDate(jd) {
        var b, c;
        if (jd > 2299160) {
            var a = jd + 32044;
            b = Math.floor((4 * a + 3) / 146097);
            c = a - Math.floor((b * 146097) / 4);
        } else {
            b = 0;
            c = jd + 32082;
        }
        var d = Math.floor((4 * c + 3) / 1461);
        var e = c - Math.floor((1461 * d) / 4);
        var m = Math.floor((5 * e + 2) / 153);
        return {
            day: e - Math.floor((153 * m + 2) / 5) + 1,
            month: m + 3 - 12 * Math.floor(m / 10),
            year: b * 100 + d - 4800 + Math.floor(m / 10)
        };
    }

    // Julian date (with fraction, UT) of the k-th new moon after Jan 1, 1900
    function newMoon(k) {
        var T = k / 1236.85;
        var T2 = T * T;
        var T3 = T2 * T;
        var dr = Math.PI / 180;
        var jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
        jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
        var M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
        var Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
        var F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
        var c1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
        c1 = c1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
        c1 = c1 - 0.0004 * Math.sin(dr * 3 * Mpr);
        c1 = c1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
        c1 = c1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
        c1 = c1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
        c1 = c1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
        var deltaT = T < -11
            ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
            : -0.000278 + 0.000265 * T + 0.000262 * T2;
        return jd1 + c1 - deltaT;
    }

    function newMoonDay(k, tz) {
        return Math.floor(newMoon(k) + 0.5 + tz / 24);
    }

    // Sun's apparent longitude in degrees [0, 360) at Julian date jd (UT)
    function sunLongitudeDegrees(jd) {
        var T = (jd - 2451545.0) / 36525;
        var T2 = T * T;
        var dr = Math.PI / 180;
        var M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
        var L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
        var DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
        DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
        var L = L0 + DL;
        return L - 360 * Math.floor(L / 360);
    }

    // Sun longitude sector (0..11, 30 degrees each) at the start of the local day
    function sunSector(dayNumber, tz) {
        return Math.floor(sunLongitudeDegrees(dayNumber - 0.5 - tz / 24) / 30);
    }

    // Day number of the start of lunar month 11 (the month containing the winter solstice)
    function lunarMonth11(year, tz) {
        var off = jdFromDate(31, 12, year) - 2415021;
        var k = Math.floor(off / MEAN_SYNODIC_MONTH);
        var nm = newMoonDay(k, tz);
        return sunSector(nm, tz) >= 9 ? newMoonDay(k - 1, tz) : nm;
    }

    // Offset after month 11 (starting at a11) of the leap month: the first month without a major solar term
    function leapMonthOffset(a11, tz) {
        var k = Math.floor((a11 - NEW_MOON_EPOCH) / MEAN_SYNODIC_MONTH + 0.5);
        var last;
        var i = 1;
        var arc = sunSector(newMoonDay(k + i, tz), tz);
        do {
            last = arc;
            i++;
            arc = sunSector(newMoonDay(k + i, tz), tz);
        } while (arc !== last && i < 14);
        return i - 1;
    }

    function jdToLunar(dayNumber, tz) {
        tz = tzOrDefault(tz);
        // The mean-month estimate can be off by a month near new moons, so step until start <= day < next start
        var k = Math.floor((dayNumber - NEW_MOON_EPOCH) / MEAN_SYNODIC_MONTH) + 1;
        while (newMoonDay(k, tz) > dayNumber) k--;
        while (newMoonDay(k + 1, tz) <= dayNumber) k++;
        var monthStart = newMoonDay(k, tz);
        var yy = jdToDate(dayNumber).year;
        var a11 = lunarMonth11(yy, tz);
        var b11 = a11;
        var lunarYear;
        if (a11 >= monthStart) {
            lunarYear = yy;
            a11 = lunarMonth11(yy - 1, tz);
        } else {
            lunarYear = yy + 1;
            b11 = lunarMonth11(yy + 1, tz);
        }
        var day = dayNumber - monthStart + 1;
        var diff = Math.floor((monthStart - a11) / 29);
        var leap = false;
        var month = diff + 11;
        if (b11 - a11 > 365) {
            var leapDiff = leapMonthOffset(a11, tz);
            if (diff >= leapDiff) {
                month = diff + 10;
                if (diff === leapDiff) leap = true;
            }
        }
        if (month > 12) month -= 12;
        if (month >= 11 && diff < 4) lunarYear -= 1;
        return { year: lunarYear, month: month, day: day, leap: leap };
    }

    function solarToLunar(date, tz) {
        return jdToLunar(jdFromDate(date.day, date.month, date.year), tz);
    }

    // Solar date of a lunar date, or null when the requested leap month does not exist. Does not validate day 30.
    function lunarToSolar(lunar, tz) {
        tz = tzOrDefault(tz);
        var a11, b11;
        if (lunar.month < 11) {
            a11 = lunarMonth11(lunar.year - 1, tz);
            b11 = lunarMonth11(lunar.year, tz);
        } else {
            a11 = lunarMonth11(lunar.year, tz);
            b11 = lunarMonth11(lunar.year + 1, tz);
        }
        var k = Math.floor(0.5 + (a11 - NEW_MOON_EPOCH) / MEAN_SYNODIC_MONTH);
        var off = lunar.month - 11;
        if (off < 0) off += 12;
        if (b11 - a11 > 365) {
            var leapOff = leapMonthOffset(a11, tz);
            var leapMonth = leapOff - 2;
            if (leapMonth <= 0) leapMonth += 12;
            if (lunar.leap && lunar.month !== leapMonth) return null;
            if (lunar.leap || off >= leapOff) off += 1;
        } else if (lunar.leap) {
            return null;
        }
        return jdToDate(newMoonDay(k + off, tz) + lunar.day - 1);
    }

    function leapMonthInCycle(a11, b11, tz) {
        if (b11 - a11 <= 365) return 0;
        var month = leapMonthOffset(a11, tz) - 2;
        if (month <= 0) month += 12;
        return month;
    }

    // Leap month number of a lunar year (1..12), or 0 when the year has none
    function leapMonthOf(lunarYear, tz) {
        tz = tzOrDefault(tz);
        // Months 1..10 fall between month 11 of the previous year and month 11 of this year; months 11..12 after it
        var early = leapMonthInCycle(lunarMonth11(lunarYear - 1, tz), lunarMonth11(lunarYear, tz), tz);
        if (early >= 1 && early <= 10) return early;
        var late = leapMonthInCycle(lunarMonth11(lunarYear, tz), lunarMonth11(lunarYear + 1, tz), tz);
        return late === 11 || late === 12 ? late : 0;
    }

    // Day on which the sun reaches the given longitude (a solar term), searched around an approximate date
    function solarTermDay(year, longitude, approxMonth, approxDay, tz) {
        tz = tzOrDefault(tz);
        var center = jdFromDate(approxDay, approxMonth, year);
        for (var jd = center - 10; jd <= center + 10; jd++) {
            var start = sunLongitudeDegrees(jd - 0.5 - tz / 24);
            var end = sunLongitudeDegrees(jd + 0.5 - tz / 24);
            var span = (end - start + 360) % 360;
            var toTarget = (longitude - start + 360) % 360;
            if (toTarget > 0 && toTarget <= span) return jdToDate(jd);
        }
        return null;
    }

    var CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
    var CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];

    // Sexagenary (Can Chi) name of a lunar year, e.g. 2026 -> "Bính Ngọ"
    function canChiYear(lunarYear) {
        return CAN[(lunarYear + 6) % 10] + ' ' + CHI[(lunarYear + 8) % 12];
    }

    root.LunarCal = {
        VN_TIMEZONE: VN_TIMEZONE,
        jdFromDate: jdFromDate,
        jdToDate: jdToDate,
        jdToLunar: jdToLunar,
        solarToLunar: solarToLunar,
        lunarToSolar: lunarToSolar,
        leapMonthOf: leapMonthOf,
        solarTermDay: solarTermDay,
        sunLongitudeDegrees: sunLongitudeDegrees,
        canChiYear: canChiYear
    };
})(typeof window !== 'undefined' ? window : globalThis);

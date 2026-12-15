// Event Reminders -- built-in dates, personal events, validation and expansion to concrete days.
// Depends on window.LunarCal (lunar.js). Exposes window.LunarEvents.

(function(root) {
    'use strict';

    var CATEGORIES = ['personal', 'festival', 'holiday', 'term', 'monthly'];
    var REPEATS = ['once', 'weekly', 'monthly', 'yearly'];
    var ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
    var MAX_TITLE = 200;
    var MAX_NOTES = 2000;
    var MAX_EVENTS = 500;

    var LUNAR_FESTIVALS = [
        { key: 'tet', month: 1, day: 1, vi: 'Tết Nguyên Đán', en: 'Lunar New Year (Tết)' },
        { key: 'tet-2', month: 1, day: 2, vi: 'Mùng 2 Tết', en: 'Tết, day 2' },
        { key: 'tet-3', month: 1, day: 3, vi: 'Mùng 3 Tết', en: 'Tết, day 3' },
        { key: 'nguyen-tieu', month: 1, day: 15, vi: 'Tết Nguyên Tiêu (Rằm tháng Giêng)', en: 'Lantern Festival (first full moon)' },
        { key: 'han-thuc', month: 3, day: 3, vi: 'Tết Hàn Thực', en: 'Cold Food Festival' },
        { key: 'hung-vuong', month: 3, day: 10, vi: 'Giỗ Tổ Hùng Vương', en: 'Hung Kings\' Commemoration Day' },
        { key: 'phat-dan', month: 4, day: 15, vi: 'Lễ Phật Đản', en: 'Buddha\'s Birthday' },
        { key: 'doan-ngo', month: 5, day: 5, vi: 'Tết Đoan Ngọ', en: 'Double Fifth Festival' },
        { key: 'vu-lan', month: 7, day: 15, vi: 'Lễ Vu Lan (Rằm tháng Bảy)', en: 'Vu Lan Festival (7th month full moon)' },
        { key: 'trung-thu', month: 8, day: 15, vi: 'Tết Trung Thu', en: 'Mid-Autumn Festival' },
        { key: 'ong-tao', month: 12, day: 23, vi: 'Ông Công Ông Táo', en: 'Kitchen Gods\' Day' }
    ];

    var NEW_YEARS_EVE = { key: 'giao-thua', vi: 'Giao thừa', en: 'Lunar New Year\'s Eve' };

    var SOLAR_HOLIDAYS = [
        { key: 'new-year', month: 1, day: 1, vi: 'Tết Dương lịch', en: 'New Year\'s Day' },
        { key: 'womens-day', month: 3, day: 8, vi: 'Quốc tế Phụ nữ', en: 'International Women\'s Day' },
        { key: 'reunification', month: 4, day: 30, vi: 'Ngày Giải phóng miền Nam', en: 'Reunification Day' },
        { key: 'labour-day', month: 5, day: 1, vi: 'Quốc tế Lao động', en: 'International Workers\' Day' },
        { key: 'children-day', month: 6, day: 1, vi: 'Quốc tế Thiếu nhi', en: 'International Children\'s Day' },
        { key: 'national-day', month: 9, day: 2, vi: 'Quốc khánh', en: 'National Day' },
        { key: 'vn-womens-day', month: 10, day: 20, vi: 'Ngày Phụ nữ Việt Nam', en: 'Vietnamese Women\'s Day' },
        { key: 'teachers-day', month: 11, day: 20, vi: 'Ngày Nhà giáo Việt Nam', en: 'Vietnamese Teachers\' Day' },
        { key: 'christmas', month: 12, day: 25, vi: 'Giáng sinh', en: 'Christmas Day' }
    ];

    // Solar terms: sun longitude in degrees and an approximate date to search around
    var SOLAR_TERMS = [
        { key: 'thanh-minh', longitude: 15, month: 4, day: 5, vi: 'Tiết Thanh Minh', en: 'Qingming (Thanh Minh)' }
    ];

    var FESTIVAL_BY_DATE = {};
    LUNAR_FESTIVALS.forEach(function(f) { FESTIVAL_BY_DATE[f.month + '/' + f.day] = f; });

    function cal() {
        return root.LunarCal;
    }

    var DATE_FORMATS = ['dmy', 'mdy', 'ymd'];

    // language: UI and built-in event names; dateFormat: dmy = dd/mm/yyyy, mdy = mm/dd/yyyy, ymd = yyyy-mm-dd
    function defaultSettings() {
        return { language: 'vi', dateFormat: 'dmy', show: { personal: true, festival: true, holiday: true, term: true, monthly: true } };
    }

    function pad2(n) {
        return (n < 10 ? '0' : '') + n;
    }

    function ymd(date) {
        return date.year + pad2(date.month) + pad2(date.day);
    }

    function isoDate(date) {
        return date.year + '-' + pad2(date.month) + '-' + pad2(date.day);
    }

    function isLeapYear(year) {
        return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    }

    function daysInMonth(year, month) {
        return new Date(Date.UTC(year, month, 0)).getUTCDate();
    }

    function monthName(month, leap, lang) {
        if (lang === 'en') return 'month ' + month + (leap ? ' (leap)' : '');
        var name = month === 1 ? 'Giêng' : month === 12 ? 'Chạp' : String(month);
        return 'tháng ' + name + (leap ? ' nhuận' : '');
    }

    function lunarLabel(lunar, lang) {
        var year = cal().canChiYear(lunar.year);
        return lang === 'en'
            ? 'Lunar ' + lunar.day + '/' + lunar.month + (lunar.leap ? ' (leap)' : '') + ', ' + year
            : 'Âm lịch ' + lunar.day + '/' + lunar.month + (lunar.leap ? ' nhuận' : '') + ' năm ' + year;
    }

    // Solar date of a lunar date; day 30 falls back to day 29 when the month is short
    function lunarToSolarClamped(year, month, day, leap) {
        var C = cal();
        var solar = C.lunarToSolar({ year: year, month: month, day: day, leap: leap });
        if (!solar || day !== 30) return solar;
        return C.solarToLunar(solar).day === 30 ? solar : C.lunarToSolar({ year: year, month: month, day: 29, leap: leap });
    }

    function makeOccurrence(key, jd, lunar, title, category, extra) {
        var date = cal().jdToDate(jd);
        return {
            uid: key + '-' + ymd(date),
            jd: jd,
            date: date,
            lunar: lunar,
            title: title,
            category: category,
            eventId: extra && extra.eventId ? extra.eventId : null,
            notes: extra && extra.notes ? extra.notes : ''
        };
    }

    function addBuiltIns(settings, fromJd, toJd, out) {
        var C = cal();
        var show = settings.show;
        var lang = settings.language;
        var jd, y;

        if (show.monthly || show.festival) {
            var lunar = C.jdToLunar(fromJd);
            for (jd = fromJd; jd <= toJd; jd++) {
                var next = C.jdToLunar(jd + 1);
                var festival = lunar.leap ? null : FESTIVAL_BY_DATE[lunar.month + '/' + lunar.day];
                if (show.festival && festival) {
                    out.push(makeOccurrence('festival-' + festival.key, jd, lunar, festival[lang], 'festival'));
                } else if (show.monthly && (lunar.day === 1 || lunar.day === 15)) {
                    var month = monthName(lunar.month, lunar.leap, lang);
                    var title = lunar.day === 1
                        ? (lang === 'en' ? 'Lunar 1st, ' + month : 'Mùng 1 ' + month)
                        : (lang === 'en' ? 'Full moon, ' + month : 'Rằm ' + month);
                    out.push(makeOccurrence('monthly-' + (lunar.day === 1 ? 'first' : 'full-moon'), jd, lunar, title, 'monthly'));
                }
                if (show.festival && !next.leap && next.month === 1 && next.day === 1) {
                    out.push(makeOccurrence('festival-' + NEW_YEARS_EVE.key, jd, lunar, NEW_YEARS_EVE[lang], 'festival'));
                }
                lunar = next;
            }
        }

        var firstYear = C.jdToDate(fromJd).year;
        var lastYear = C.jdToDate(toJd).year;
        for (y = firstYear; y <= lastYear; y++) {
            if (show.holiday) {
                SOLAR_HOLIDAYS.forEach(function(h) {
                    var hjd = C.jdFromDate(h.day, h.month, y);
                    if (hjd >= fromJd && hjd <= toJd) out.push(makeOccurrence('holiday-' + h.key, hjd, C.jdToLunar(hjd), h[lang], 'holiday'));
                });
            }
            if (show.term) {
                SOLAR_TERMS.forEach(function(t) {
                    var date = C.solarTermDay(y, t.longitude, t.month, t.day);
                    if (!date) return;
                    var tjd = C.jdFromDate(date.day, date.month, date.year);
                    if (tjd >= fromJd && tjd <= toJd) out.push(makeOccurrence('term-' + t.key, tjd, C.jdToLunar(tjd), t[lang], 'term'));
                });
            }
        }
    }

    function addPersonal(event, fromJd, toJd, out) {
        var C = cal();
        var firstYear, lastYear;
        var extra = { eventId: event.id, notes: event.notes };
        // Reads fromJd/toJd at call time, after the start/end clamp below
        var push = function(jd) {
            if (jd >= fromJd && jd <= toJd) out.push(makeOccurrence('personal-' + event.id, jd, C.jdToLunar(jd), event.title, 'personal', extra));
        };
        var y, jd;

        // Optional start/end dates limit repeating events
        if (event.startDate) fromJd = Math.max(fromJd, isoToJd(event.startDate));
        if (event.endDate) toJd = Math.min(toJd, isoToJd(event.endDate));
        if (fromJd > toJd) return;
        firstYear = C.jdToDate(fromJd).year;
        lastYear = C.jdToDate(toJd).year;

        if (event.repeat === 'once') {
            jd = onceJd(event);
            if (jd !== null) push(jd);
            return;
        }

        if (event.repeat === 'weekly') {
            // JDN % 7 is the weekday with Monday = 0
            for (jd = fromJd + ((event.weekday - (fromJd % 7)) + 7) % 7; jd <= toJd; jd += 7) push(jd);
            return;
        }

        if (event.repeat === 'monthly') {
            if (event.calendar === 'solar') {
                // Day 29-31 falls back to the last day in shorter months
                var start = C.jdToDate(fromJd);
                for (var index = start.year * 12 + start.month - 1; ; index++) {
                    var my = Math.floor(index / 12);
                    var mm = (index % 12) + 1;
                    if (C.jdFromDate(1, mm, my) > toJd) break;
                    push(C.jdFromDate(Math.min(event.day, daysInMonth(my, mm)), mm, my));
                }
            } else {
                // Every lunar month, leap months included; day 30 falls back to 29 in a 29-day month
                var lunar = C.jdToLunar(fromJd);
                for (jd = fromJd; jd <= toJd; jd++) {
                    var next = C.jdToLunar(jd + 1);
                    if (lunar.day === event.day || (event.day === 30 && lunar.day === 29 && next.day === 1)) push(jd);
                    lunar = next;
                }
            }
            return;
        }

        if (event.calendar === 'solar') {
            for (y = firstYear; y <= lastYear; y++) {
                var day = event.month === 2 && event.day === 29 && !isLeapYear(y) ? 28 : event.day;
                if (day > daysInMonth(y, event.month)) continue;
                push(C.jdFromDate(day, event.month, y));
            }
            return;
        }

        // Lunar months 11 and 12 fall in the next solar year, so scan one extra lunar year each side
        for (y = firstYear - 1; y <= lastYear + 1; y++) {
            var leaps = event.alsoInLeapMonth && C.leapMonthOf(y) === event.month ? [false, true] : [false];
            for (var i = 0; i < leaps.length; i++) {
                var date = lunarToSolarClamped(y, event.month, event.day, leaps[i]);
                if (date) push(C.jdFromDate(date.day, date.month, date.year));
            }
        }
    }

    // All occurrences in [fromJd, toJd] for the enabled categories, sorted by day then category
    function occurrences(data, fromJd, toJd) {
        var out = [];
        addBuiltIns(data.settings, fromJd, toJd, out);
        if (data.settings.show.personal) {
            data.events.forEach(function(event) { addPersonal(event, fromJd, toJd, out); });
        }
        return out.sort(function(a, b) {
            return a.jd - b.jd ||
                CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) ||
                (a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
        });
    }

    // Entries for an .ics export: built-ins (per data.settings.show) and lunar/one-time personal events as single
    // days in [fromJd, toJd]; solar and weekly repeating events as one entry with an `rrule`, starting on their
    // first date on or after fromJd (or their start date) and running past toJd until their end date, if any
    function exportEntries(data, fromJd, toJd) {
        var builtInSettings = { language: data.settings.language, show: {} };
        CATEGORIES.forEach(function(c) { builtInSettings.show[c] = c !== 'personal' && data.settings.show[c]; });
        var out = occurrences({ settings: builtInSettings, events: [] }, fromJd, toJd);
        data.events.forEach(function(event) {
            var rrule = rruleFor(event);
            if (!rrule) {
                addPersonal(event, fromJd, toJd, out);
                return;
            }
            var first = nextOccurrence(event, fromJd);
            if (!first || first.jd > toJd) return;
            first.uid = 'personal-' + event.id + '-series';
            first.rrule = rrule;
            out.push(first);
        });
        return out.sort(function(a, b) { return a.jd - b.jd || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0); });
    }

    // Next occurrence of one personal event on or after fromJd (or its start date, if later), within about 14 months
    function nextOccurrence(event, fromJd) {
        var out = [];
        if (event.startDate) fromJd = Math.max(fromJd, isoToJd(event.startDate));
        addPersonal(event, fromJd, fromJd + 430, out);
        out.sort(function(a, b) { return a.jd - b.jd; });
        return out[0] || null;
    }

    // Titles of the events shown (per data.settings.show) on todayJd and the day after, for the daily notification
    function dueSoon(data, todayJd) {
        var due = { today: [], tomorrow: [] };
        occurrences(data, todayJd, todayJd + 1).forEach(function(o) {
            var list = o.jd === todayJd ? due.today : due.tomorrow;
            if (list.indexOf(o.title) === -1) list.push(o.title);
        });
        return due;
    }

    function occursOn(event, jd) {
        var out = [];
        addPersonal(event, jd, jd, out);
        return out.length > 0;
    }

    // Number of days (29 or 30) of a lunar month, or 0 when that (leap) month does not exist
    function lunarMonthLength(year, month, leap) {
        var C = cal();
        var first = C.lunarToSolar({ year: year, month: month, day: 1, leap: leap });
        if (!first) return 0;
        return C.jdToLunar(C.jdFromDate(first.day, first.month, first.year) + 29).day === 30 ? 30 : 29;
    }

    // Day number of a one-time event, or null when the date does not exist
    function onceJd(event) {
        var C = cal();
        if (event.calendar === 'solar') {
            return event.day <= daysInMonth(event.year, event.month) ? C.jdFromDate(event.day, event.month, event.year) : null;
        }
        if (event.day > lunarMonthLength(event.year, event.month, event.leap)) return null;
        var date = C.lunarToSolar({ year: event.year, month: event.month, day: event.day, leap: event.leap });
        return date ? C.jdFromDate(date.day, date.month, date.year) : null;
    }

    var RRULE_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

    // RFC 5545 RRULE value for a repeating event, or null when it has no RRULE form (lunar dates, one-time events).
    // Matches addPersonal: solar day 29-31 falls back to the last day of shorter months, Feb 29 to Feb 28.
    function rruleFor(event) {
        var until = event.endDate ? ';UNTIL=' + event.endDate.replace(/-/g, '') : '';
        if (event.repeat === 'weekly') return 'FREQ=WEEKLY;BYDAY=' + RRULE_DAYS[event.weekday] + until;
        if (event.calendar !== 'solar') return null;
        if (event.repeat === 'monthly') {
            if (event.day <= 28) return 'FREQ=MONTHLY;BYMONTHDAY=' + event.day + until;
            // The latest of days 28..day that the month has, e.g. day 31 -> Feb 28, Apr 30
            var days = [];
            for (var d = 28; d <= event.day; d++) days.push(d);
            return 'FREQ=MONTHLY;BYMONTHDAY=' + days.join(',') + ';BYSETPOS=-1' + until;
        }
        if (event.repeat === 'yearly') {
            var byDay = event.month === 2 && event.day === 29 ? '-1' : String(event.day);
            return 'FREQ=YEARLY;BYMONTH=' + event.month + ';BYMONTHDAY=' + byDay + until;
        }
        return null;
    }

    function isInt(v, min, max) {
        return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= min && v <= max;
    }

    var ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

    // Day number of a valid 'YYYY-MM-DD' solar date in 1900-2100, else null
    function isoToJd(value) {
        var m = typeof value === 'string' ? ISO_DATE.exec(value) : null;
        if (!m) return null;
        var year = Number(m[1]);
        var month = Number(m[2]);
        var day = Number(m[3]);
        if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
        return cal().jdFromDate(day, month, year);
    }

    // Adds optional startDate/endDate (repeating events only); false when one is invalid or the end is before the start
    function addDateLimits(event, raw) {
        var start = raw.startDate === undefined || raw.startDate === '' || raw.startDate === null ? null : isoToJd(raw.startDate);
        var end = raw.endDate === undefined || raw.endDate === '' || raw.endDate === null ? null : isoToJd(raw.endDate);
        if ((raw.startDate && start === null) || (raw.endDate && end === null)) return false;
        if (start !== null && end !== null && end < start) return false;
        if (start !== null) event.startDate = raw.startDate;
        if (end !== null) event.endDate = raw.endDate;
        return true;
    }

    // Validates one untrusted event; returns a clean copy with only the fields its repeat uses, or null.
    // Events saved before repeats existed have no "repeat" and are yearly.
    function sanitizeEvent(raw) {
        if (!raw || typeof raw !== 'object') return null;
        if (typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id)) return null;
        var title = typeof raw.title === 'string' ? raw.title.trim() : '';
        if (!title || title.length > MAX_TITLE) return null;
        var repeat = raw.repeat === undefined ? 'yearly' : raw.repeat;
        if (REPEATS.indexOf(repeat) === -1) return null;
        var event = { id: raw.id, title: title, repeat: repeat };
        var notes = typeof raw.notes === 'string' ? raw.notes.trim().slice(0, MAX_NOTES) : '';

        if (repeat === 'weekly') {
            if (!isInt(raw.weekday, 0, 6)) return null;
            event.calendar = 'solar';
            event.weekday = raw.weekday;
            if (!addDateLimits(event, raw)) return null;
            event.notes = notes;
            return event;
        }

        if (raw.calendar !== 'lunar' && raw.calendar !== 'solar') return null;
        event.calendar = raw.calendar;
        var lunar = raw.calendar === 'lunar';

        if (repeat === 'monthly') {
            if (!isInt(raw.day, 1, lunar ? 30 : 31)) return null;
            event.day = raw.day;
            if (!addDateLimits(event, raw)) return null;
            event.notes = notes;
            return event;
        }

        if (!isInt(raw.month, 1, 12)) return null;

        if (repeat === 'yearly') {
            // Solar days are checked against a leap year so Feb 29 stays valid
            if (!isInt(raw.day, 1, lunar ? 30 : daysInMonth(2024, raw.month))) return null;
            event.month = raw.month;
            event.day = raw.day;
            event.alsoInLeapMonth = lunar && raw.alsoInLeapMonth === true;
            if (!addDateLimits(event, raw)) return null;
            event.notes = notes;
            return event;
        }

        // once: the date must exist (leap month present that year, day 30 only in a 30-day month)
        if (!isInt(raw.year, 1900, 2100)) return null;
        var leap = lunar && raw.leap === true;
        var maxDay = lunar ? lunarMonthLength(raw.year, raw.month, leap) : daysInMonth(raw.year, raw.month);
        if (!isInt(raw.day, 1, maxDay)) return null;
        event.year = raw.year;
        event.month = raw.month;
        event.day = raw.day;
        event.leap = leap;
        event.notes = notes;
        return event;
    }

    // Validates untrusted stored or imported data; invalid or duplicate events are dropped and counted
    function sanitizeData(raw) {
        var data = { settings: defaultSettings(), events: [] };
        var dropped = 0;
        if (!raw || typeof raw !== 'object') return { data: data, dropped: 0 };
        var s = raw.settings;
        if (s && typeof s === 'object') {
            if (s.language === 'vi' || s.language === 'en') data.settings.language = s.language;
            if (DATE_FORMATS.indexOf(s.dateFormat) !== -1) data.settings.dateFormat = s.dateFormat;
            if (s.show && typeof s.show === 'object') {
                CATEGORIES.forEach(function(c) {
                    if (typeof s.show[c] === 'boolean') data.settings.show[c] = s.show[c];
                });
            }
        }
        if (Array.isArray(raw.events)) {
            var seen = {};
            raw.events.forEach(function(e) {
                var clean = sanitizeEvent(e);
                if (!clean || seen[clean.id] || data.events.length >= MAX_EVENTS) {
                    dropped++;
                    return;
                }
                seen[clean.id] = true;
                data.events.push(clean);
            });
        }
        return { data: data, dropped: dropped };
    }

    function newEventId() {
        return 'ev-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 8);
    }

    root.LunarEvents = {
        CATEGORIES: CATEGORIES,
        MAX_TITLE: MAX_TITLE,
        MAX_NOTES: MAX_NOTES,
        defaultSettings: defaultSettings,
        occurrences: occurrences,
        nextOccurrence: nextOccurrence,
        occursOn: occursOn,
        dueSoon: dueSoon,
        isoToJd: isoToJd,
        rruleFor: rruleFor,
        exportEntries: exportEntries,
        onceJd: onceJd,
        lunarMonthLength: lunarMonthLength,
        REPEATS: REPEATS,
        sanitizeEvent: sanitizeEvent,
        sanitizeData: sanitizeData,
        newEventId: newEventId,
        lunarLabel: lunarLabel,
        monthName: monthName,
        ymd: ymd,
        isoDate: isoDate
    };
})(typeof window !== 'undefined' ? window : globalThis);

// Event Reminders -- data for the Windows Widgets board card: today's solar and lunar date and the next personal events.
// Used by sw.js through importScripts and by the Node tests. Needs lunar.js and events.js loaded first.

(function(root) {
    'use strict';

    var WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    var WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    var MAX_UPCOMING = 3;
    var WINDOW_DAYS = 60;

    function pad(n) {
        return (n < 10 ? '0' : '') + n;
    }

    // Day and month in the app's date format (dmy default, mdy, ymd)
    function dayMonth(d, format) {
        if (format === 'ymd') return pad(d.month) + '-' + pad(d.day);
        return format === 'mdy' ? pad(d.month) + '/' + pad(d.day) : pad(d.day) + '/' + pad(d.month);
    }

    function relative(diff) {
        return diff === 0 ? 'Hôm nay' : diff === 1 ? 'Ngày mai' : 'còn ' + diff + ' ngày';
    }

    // Next date of each personal event within WINDOW_DAYS of todayJd, soonest first, at most MAX_UPCOMING
    function upcoming(data, todayJd) {
        var C = root.LunarCal;
        var E = root.LunarEvents;
        var format = data.settings && data.settings.dateFormat;
        var rows = [];
        (data.events || []).forEach(function(event) {
            var jd = null;
            if (event.repeat === 'once') {
                jd = E.onceJd(event);
            } else {
                var next = E.nextOccurrence(event, todayJd);
                jd = next ? next.jd : null;
            }
            if (jd !== null && jd >= todayJd && jd - todayJd <= WINDOW_DAYS) {
                rows.push({ jd: jd, title: event.title });
            }
        });
        rows.sort(function(a, b) { return a.jd - b.jd || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0); });
        return rows.slice(0, MAX_UPCOMING).map(function(row) {
            var d = C.jdToDate(row.jd);
            var weekday = WEEKDAYS_SHORT[new Date(d.year, d.month - 1, d.day).getDay()];
            return { when: weekday + ', ' + dayMonth(d, format), title: row.title, rel: relative(row.jd - todayJd) };
        });
    }

    // Card data for a local Date and the stored app data (null when the app has not shared any events yet)
    function today(date, data) {
        var C = root.LunarCal;
        var solar = { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
        var lunar = C.solarToLunar(solar);
        var events = data ? root.LunarEvents.sanitizeData(data).data : null;
        var list = events ? upcoming(events, C.jdFromDate(solar.day, solar.month, solar.year)) : [];
        return {
            weekday: WEEKDAYS[date.getDay()],
            solar: pad(solar.day) + '/' + pad(solar.month) + '/' + solar.year,
            lunar: 'Âm lịch ' + lunar.day + '/' + lunar.month + (lunar.leap ? ' (nhuận)' : '') +
                ', năm ' + C.canChiYear(lunar.year),
            note: lunar.day === 1 ? 'Mùng 1' : lunar.day === 15 ? 'Rằm' : '',
            upcoming: list,
            hasUpcoming: list.length > 0,
            emptyText: events ? 'Không có sự kiện trong ' + WINDOW_DAYS + ' ngày tới' : 'Mở ứng dụng một lần để hiện sự kiện của bạn'
        };
    }

    root.WidgetData = { today: today, upcoming: upcoming, WINDOW_DAYS: WINDOW_DAYS };
})(typeof window !== 'undefined' ? window : globalThis);

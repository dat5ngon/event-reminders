// Event Reminders -- data for the Windows Widgets board card (today's solar and lunar date).
// Used by sw.js through importScripts and by the Node tests. Needs lunar.js loaded first.

(function(root) {
    'use strict';

    var WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

    function pad(n) {
        return (n < 10 ? '0' : '') + n;
    }

    // Card data for a local Date: weekday, dd/mm/yyyy, lunar day/month with the can-chi year, and a Rằm/Mùng 1 note.
    function today(date) {
        var solar = { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
        var lunar = root.LunarCal.solarToLunar(solar);
        var note = lunar.day === 1 ? 'Mùng 1' : lunar.day === 15 ? 'Rằm' : '';
        return {
            weekday: WEEKDAYS[date.getDay()],
            solar: pad(solar.day) + '/' + pad(solar.month) + '/' + solar.year,
            lunar: 'Âm lịch ' + lunar.day + '/' + lunar.month + (lunar.leap ? ' (nhuận)' : '') +
                ', năm ' + root.LunarCal.canChiYear(lunar.year),
            note: note
        };
    }

    root.WidgetData = { today: today };
})(typeof window !== 'undefined' ? window : globalThis);

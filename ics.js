// Event Reminders -- iCalendar (RFC 5545) export of occurrences as all-day events; alarms only when asked for.
// Depends on window.LunarCal and window.LunarEvents. Exposes window.LunarIcs.

(function(root) {
    'use strict';

    var UID_DOMAIN = 'event-reminders';

    // Escapes a TEXT value (RFC 5545 section 3.3.11)
    function escapeText(value) {
        return String(value)
            .replace(/\\/g, '\\\\')
            .replace(/;/g, '\\;')
            .replace(/,/g, '\\,')
            .replace(/\r\n|\r|\n/g, '\\n');
    }

    function utf8Length(ch) {
        var code = ch.codePointAt(0);
        return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    }

    // Folds a content line to at most 75 octets per line without splitting a UTF-8 character
    function foldLine(line) {
        var parts = [];
        var current = '';
        var bytes = 0;
        var limit = 75;
        var chars = Array.from(line);
        for (var i = 0; i < chars.length; i++) {
            var size = utf8Length(chars[i]);
            if (bytes + size > limit) {
                parts.push(current);
                current = '';
                bytes = 0;
                limit = 74; // continuation lines start with a space
            }
            current += chars[i];
            bytes += size;
        }
        parts.push(current);
        return parts.join('\r\n ');
    }

    function utcStamp(date) {
        return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    }

    // A repeating entry's lunar date changes every time, so it only gets the notes
    function describe(occurrence, lang) {
        var E = root.LunarEvents;
        if (occurrence.rrule) return occurrence.notes || '';
        var lines = [E.lunarLabel(occurrence.lunar, lang)];
        if (occurrence.notes) lines.push(occurrence.notes);
        return lines.join('\n');
    }

    // occurrences: single days; one with an `rrule` (RRULE value) becomes a repeating series starting on its date.
    // options: { name, language, now (Date), refreshHours (optional, for subscribed feeds),
    //   alarms (optional): TRIGGER durations relative to the start of the day, added to personal events only }
    function buildCalendar(occurrences, options) {
        var E = root.LunarEvents;
        var C = root.LunarCal;
        var lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//event-reminders//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'X-WR-CALNAME:' + escapeText(options.name)
        ];
        if (options.refreshHours) {
            lines.push('REFRESH-INTERVAL;VALUE=DURATION:PT' + options.refreshHours + 'H');
            lines.push('X-PUBLISHED-TTL:PT' + options.refreshHours + 'H');
        }
        var stamp = utcStamp(options.now);
        occurrences.forEach(function(o) {
            lines.push(
                'BEGIN:VEVENT',
                'UID:' + o.uid + '@' + UID_DOMAIN,
                'DTSTAMP:' + stamp,
                'DTSTART;VALUE=DATE:' + E.ymd(o.date),
                'DTEND;VALUE=DATE:' + E.ymd(C.jdToDate(o.jd + 1))
            );
            if (o.rrule) lines.push('RRULE:' + o.rrule);
            lines.push('SUMMARY:' + escapeText(o.title));
            var description = describe(o, options.language);
            if (description) lines.push('DESCRIPTION:' + escapeText(description));
            lines.push('CATEGORIES:' + escapeText(o.category), 'TRANSP:TRANSPARENT');
            if (o.category === 'personal') {
                (options.alarms || []).forEach(function(trigger) {
                    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + escapeText(o.title), 'TRIGGER:' + trigger, 'END:VALARM');
                });
            }
            lines.push('END:VEVENT');
        });
        lines.push('END:VCALENDAR');
        return lines.map(foldLine).join('\r\n') + '\r\n';
    }

    // Export reminder choices: 8:00 on the day is 8 hours after the all-day start, 8:00 the day before is 16 hours before it
    var ALARMS = {
        none: [],
        sameDay: ['PT8H'],
        dayBefore: ['-PT16H'],
        both: ['-PT16H', 'PT8H']
    };

    root.LunarIcs = {
        ALARMS: ALARMS,
        escapeText: escapeText,
        foldLine: foldLine,
        buildCalendar: buildCalendar
    };
})(typeof window !== 'undefined' ? window : globalThis);

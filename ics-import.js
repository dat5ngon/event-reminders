// Event Reminders -- reads .ics files (Google Calendar, iPhone, Outlook, this app's own export)
// into import candidates. No DOM here; app.js shows the preview.
// Depends on window.LunarCal and window.LunarEvents. Exposes window.LunarIcsImport.

(function(root) {
    'use strict';

    var MAX_CANDIDATES = 500;
    var WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
    var OWN_DOMAIN = '@event-reminders';
    var OWN_DATED = /^personal-(.+)-(\d{8})@event-reminders$/;
    var OWN_SERIES = /^personal-(.+)-series@event-reminders$/;
    var OWN_BUILT_IN = /^(festival|holiday|monthly|term)-.+@event-reminders$/;
    // Titles that are usually kept by the lunar calendar: the "Âm lịch" switch starts on for these.
    // Words are matched by spaces, not \b, which does not see Vietnamese letters as word characters.
    var LUNAR_HINT = /(^|\s)(giỗ|gio|rằm|ram)(\s|$)|âm lịch|am lich/i;

    function cal() { return root.LunarCal; }
    function events() { return root.LunarEvents; }

    // ── Parsing ──

    // Joins folded lines (a line break followed by a space or tab continues the previous line)
    function unfold(text) {
        return String(text).replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    }

    function unescapeText(value) {
        return value.replace(/\\([\\;,nN])/g, function(match, ch) {
            return ch === 'n' || ch === 'N' ? '\n' : ch;
        });
    }

    // "NAME;PARAM=x;PARAM2=y:value" -> { name, params, value }; the first ':' outside quotes ends the parameters
    function parseLine(line) {
        var inQuotes = false;
        for (var i = 0; i < line.length; i++) {
            var ch = line.charAt(i);
            if (ch === '"') inQuotes = !inQuotes;
            else if (ch === ':' && !inQuotes) break;
        }
        if (i >= line.length) return null;
        var head = line.substring(0, i).split(';');
        var params = {};
        for (var p = 1; p < head.length; p++) {
            var eq = head[p].indexOf('=');
            if (eq > 0) params[head[p].substring(0, eq).toUpperCase()] = head[p].substring(eq + 1).replace(/^"|"$/g, '');
        }
        return { name: head[0].toUpperCase(), params: params, value: line.substring(i + 1) };
    }

    // VEVENTs as maps of their first property of each name (nested VALARMs are skipped)
    function parseEvents(text) {
        var lines = unfold(text);
        var result = [];
        var current = null;
        var depth = 0;
        for (var i = 0; i < lines.length; i++) {
            var prop = parseLine(lines[i]);
            if (!prop) continue;
            if (prop.name === 'BEGIN') {
                if (prop.value.toUpperCase() === 'VEVENT' && !current) {
                    current = {};
                    depth = 0;
                } else if (current) {
                    depth++;
                }
                continue;
            }
            if (prop.name === 'END') {
                if (current && depth > 0) depth--;
                else if (current && prop.value.toUpperCase() === 'VEVENT') {
                    result.push(current);
                    current = null;
                }
                continue;
            }
            if (current && depth === 0 && !current[prop.name]) current[prop.name] = prop;
        }
        return result;
    }

    // DTSTART/UNTIL value -> { jd, allDay } or null. UTC times ("Z") move to the local date;
    // times with TZID or no zone keep their written date.
    function parseDate(value) {
        var m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(String(value).trim());
        if (!m) return null;
        var year = Number(m[1]);
        var month = Number(m[2]);
        var day = Number(m[3]);
        if (m[7] === 'Z') {
            var local = new Date(Date.UTC(year, month - 1, day, Number(m[4]), Number(m[5]), Number(m[6])));
            year = local.getFullYear();
            month = local.getMonth() + 1;
            day = local.getDate();
        }
        if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
        var jd = cal().jdFromDate(day, month, year);
        var back = cal().jdToDate(jd);
        if (back.day !== day || back.month !== month) return null;
        return { jd: jd, allDay: !m[4] };
    }

    function parseRule(value) {
        var rule = {};
        String(value).split(';').forEach(function(part) {
            var eq = part.indexOf('=');
            if (eq > 0) rule[part.substring(0, eq).toUpperCase()] = part.substring(eq + 1).toUpperCase();
        });
        return rule;
    }

    function isoOf(jd) {
        return events().isoDate(cal().jdToDate(jd));
    }

    // ── Mapping to app events ──

    // The app's form of an RRULE starting on startJd: { repeat, day/month/weekday } or null when it has none
    function mapRule(rule, startJd) {
        var date = cal().jdToDate(startJd);
        var interval = rule.INTERVAL ? Number(rule.INTERVAL) : 1;
        if (interval !== 1 || rule.COUNT || rule.BYWEEKNO || rule.BYYEARDAY || rule.BYHOUR) return null;
        var monthDays = rule.BYMONTHDAY ? rule.BYMONTHDAY.split(',') : [];
        var byDay = rule.BYDAY ? rule.BYDAY.split(',') : [];

        if (rule.FREQ === 'WEEKLY') {
            if (rule.BYSETPOS || monthDays.length || byDay.length > 1) return null;
            if (byDay.length === 1 && WEEKDAYS.indexOf(byDay[0]) !== startJd % 7) return null;
            return { repeat: 'weekly', weekday: startJd % 7 };
        }
        if (rule.FREQ === 'MONTHLY') {
            if (byDay.length || rule.BYMONTH) return null;
            if (!monthDays.length && !rule.BYSETPOS) return { repeat: 'monthly', day: date.day };
            if (monthDays.length === 1 && !rule.BYSETPOS && Number(monthDays[0]) === date.day) return { repeat: 'monthly', day: date.day };
            // This app's month-end form: BYMONTHDAY=28,29,...,d;BYSETPOS=-1
            if (rule.BYSETPOS === '-1' && monthDays[0] === '28') {
                var last = Number(monthDays[monthDays.length - 1]);
                if (last >= 28 && last <= 31 && monthDays.length === last - 27) return { repeat: 'monthly', day: last };
            }
            return null;
        }
        if (rule.FREQ === 'YEARLY') {
            if (byDay.length || rule.BYSETPOS) return null;
            if (rule.BYMONTH && Number(rule.BYMONTH) !== date.month) return null;
            // BYMONTHDAY=-1 in February is this app's "Feb 29, else Feb 28"
            if (monthDays.length === 1 && monthDays[0] === '-1' && date.month === 2) return { repeat: 'yearly', month: 2, day: 29 };
            if (monthDays.length && !(monthDays.length === 1 && Number(monthDays[0]) === date.day)) return null;
            return { repeat: 'yearly', month: date.month, day: date.day };
        }
        return null;
    }

    // Lunar fields for the same real day jd, or null for weekly events
    function lunarFields(repeat, jd) {
        var l = cal().jdToLunar(jd);
        if (repeat === 'yearly') return { repeat: 'yearly', calendar: 'lunar', month: l.month, day: l.day, alsoInLeapMonth: false };
        if (repeat === 'monthly') return { repeat: 'monthly', calendar: 'lunar', day: l.day };
        if (repeat === 'once') return { repeat: 'once', calendar: 'lunar', year: l.year, month: l.month, day: l.day, leap: l.leap };
        return null;
    }

    function solarFields(mapped, jd) {
        var d = cal().jdToDate(jd);
        if (!mapped) return { repeat: 'once', calendar: 'solar', year: d.year, month: d.month, day: d.day };
        if (mapped.repeat === 'weekly') return { repeat: 'weekly', weekday: mapped.weekday };
        if (mapped.repeat === 'monthly') return { repeat: 'monthly', calendar: 'solar', day: mapped.day };
        return { repeat: 'yearly', calendar: 'solar', month: mapped.month, day: mapped.day };
    }

    function withLimits(fields, limits) {
        if (!fields || fields.repeat === 'once') return fields;
        var copy = {};
        Object.keys(fields).forEach(function(k) { copy[k] = fields[k]; });
        if (limits.startDate) copy.startDate = limits.startDate;
        if (limits.endDate) copy.endDate = limits.endDate;
        return copy;
    }

    // This app's per-date entries for one event, regrouped: same lunar day and month every time -> lunar yearly;
    // same lunar day in different months -> lunar monthly; otherwise each date stays a one-time event
    function regroupOwn(entries) {
        entries.sort(function(a, b) { return a.jd - b.jd; });
        var lunars = entries.map(function(e) { return cal().jdToLunar(e.jd); });
        var sameDay = lunars.every(function(l) { return l.day === lunars[0].day; });
        var sameMonth = lunars.every(function(l) { return l.month === lunars[0].month && !l.leap; });
        if (entries.length >= 2 && sameDay && sameMonth) return [{ entry: entries[0], lunarRepeat: 'yearly' }];
        if (entries.length >= 2 && sameDay) return [{ entry: entries[0], lunarRepeat: 'monthly' }];
        return entries.map(function(e) { return { entry: e, lunarRepeat: null }; });
    }

    // This app's export puts "Âm lịch d/m năm ..." (or "Lunar ...") before the notes; drop it
    function ownNotes(description) {
        return description.replace(/^(Âm lịch|Lunar) [^\n]*\n?/, '');
    }

    // Compares the date rule of two events after both pass sanitizeEvent, so a missing field and its
    // default (alsoInLeapMonth: false, calendar: 'solar' for weekly) count as the same
    function sameRule(a, b) {
        var keys = ['repeat', 'calendar', 'day', 'month', 'year', 'weekday', 'leap', 'alsoInLeapMonth'];
        return keys.every(function(k) { return (a[k] === undefined ? null : a[k]) === (b[k] === undefined ? null : b[k]); });
    }

    function normalizeTitle(title) {
        return String(title).trim().toLowerCase().replace(/\s+/g, ' ');
    }

    function asEvent(fields) {
        var raw = { id: 'dup-check', title: 'dup-check' };
        Object.keys(fields).forEach(function(k) { raw[k] = fields[k]; });
        return events().sanitizeEvent(raw);
    }

    // True when an existing event has the same title and the same date rule (start/end dates ignored)
    function isDuplicate(fields, title, existing) {
        var name = normalizeTitle(title);
        var candidate = asEvent(fields);
        if (!candidate) return false;
        return existing.some(function(e) {
            var other = asEvent(e);
            return other && normalizeTitle(e.title) === name && sameRule(other, candidate);
        });
    }

    // Fields for a candidate as currently switched (lunar or solar)
    function currentFields(candidate) {
        return candidate.useLunar && candidate.lunar ? candidate.lunar : candidate.solar;
    }

    function makeCandidate(index, entry, mapped, limits, unsupported, existing, lunarRepeat) {
        var solar = withLimits(solarFields(mapped, entry.jd), limits);
        var repeat = solar.repeat;
        var lunar = repeat === 'weekly' ? null : withLimits(lunarFields(lunarRepeat || repeat, entry.jd), limits);
        var candidate = {
            key: 'c' + index,
            title: entry.title,
            notes: entry.notes,
            allDay: entry.allDay,
            anchorJd: entry.jd,
            solar: solar,
            lunar: lunar,
            // Own lunar entries come back as lunar; titles like "Giỗ ..." start with the switch on
            useLunar: Boolean(lunar && (lunarRepeat || LUNAR_HINT.test(entry.title))),
            suggestedLunar: Boolean(lunar && !lunarRepeat && LUNAR_HINT.test(entry.title)),
            unsupported: unsupported,
            include: true,
            duplicate: false
        };
        candidate.duplicate = isDuplicate(currentFields(candidate), candidate.title, existing);
        // Timed one-off entries are usually meetings: listed, but not ticked
        candidate.include = !candidate.duplicate && (entry.allDay || Boolean(mapped));
        return candidate;
    }

    // Reads an .ics text into import candidates for the preview.
    // existing: the app's events (for duplicates). Returns { candidates, skipped: {...}, total }.
    function readIcs(text, existing) {
        var skipped = { builtIn: 0, cancelled: 0, changedInstance: 0, invalid: 0, overLimit: 0 };
        var raw = parseEvents(text);
        var own = {};
        var ownOrder = [];
        var candidates = [];
        var plain = [];

        raw.forEach(function(ev) {
            var uid = ev.UID ? ev.UID.value.trim() : '';
            if (OWN_BUILT_IN.test(uid)) { skipped.builtIn++; return; }
            if (ev.STATUS && ev.STATUS.value.toUpperCase() === 'CANCELLED') { skipped.cancelled++; return; }
            if (ev['RECURRENCE-ID']) { skipped.changedInstance++; return; }
            var start = ev.DTSTART ? parseDate(ev.DTSTART.value) : null;
            var title = ev.SUMMARY ? unescapeText(ev.SUMMARY.value).trim().slice(0, 200) : '';
            if (!start || !title) { skipped.invalid++; return; }
            var description = ev.DESCRIPTION ? unescapeText(ev.DESCRIPTION.value) : '';
            var entry = { jd: start.jd, allDay: start.allDay, title: title, notes: description.trim(), rule: ev.RRULE ? parseRule(ev.RRULE.value) : null };

            var dated = OWN_DATED.exec(uid);
            if (dated && !entry.rule) {
                entry.notes = ownNotes(description).trim();
                if (!own[dated[1]]) { own[dated[1]] = []; ownOrder.push(dated[1]); }
                own[dated[1]].push(entry);
                return;
            }
            if (OWN_SERIES.test(uid)) entry.notes = ownNotes(description).trim();
            plain.push(entry);
        });

        var index = 0;
        ownOrder.forEach(function(id) {
            regroupOwn(own[id]).forEach(function(group) {
                // The solar alternative of a regrouped lunar event repeats on its first date's solar day (and month)
                var first = cal().jdToDate(group.entry.jd);
                var mapped = group.lunarRepeat ? { repeat: group.lunarRepeat, month: first.month, day: first.day } : null;
                candidates.push(makeCandidate(index++, group.entry, mapped, {}, false, existing, group.lunarRepeat));
            });
        });
        var now = new Date();
        var todayJd = cal().jdFromDate(now.getDate(), now.getMonth() + 1, now.getFullYear());
        plain.forEach(function(entry) {
            var mapped = entry.rule ? mapRule(entry.rule, entry.jd) : null;
            var limits = {};
            if (mapped && entry.rule.UNTIL) {
                var until = parseDate(entry.rule.UNTIL);
                if (until) limits.endDate = isoOf(until.jd);
            }
            // Weekly and monthly series start where the file says; yearly ones only when that is still ahead
            // (a birthday entered in 1990 should not show "from 1990")
            if (mapped && (mapped.repeat !== 'yearly' || entry.jd > todayJd)) limits.startDate = isoOf(entry.jd);
            candidates.push(makeCandidate(index++, entry, mapped, limits, Boolean(entry.rule && !mapped), existing, null));
        });

        // All-day entries first (the likely anniversaries and birthdays), then the rest
        candidates.sort(function(a, b) { return (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0); });
        var total = candidates.length;
        if (candidates.length > MAX_CANDIDATES) {
            skipped.overLimit = candidates.length - MAX_CANDIDATES;
            candidates = candidates.slice(0, MAX_CANDIDATES);
        }
        return { candidates: candidates, skipped: skipped, total: total };
    }

    // Switches a candidate between lunar and solar and re-checks it against existing events
    function setLunar(candidate, useLunar, existing) {
        candidate.useLunar = Boolean(useLunar && candidate.lunar);
        var wasDuplicate = candidate.duplicate;
        candidate.duplicate = isDuplicate(currentFields(candidate), candidate.title, existing);
        if (candidate.duplicate) candidate.include = false;
        else if (wasDuplicate) candidate.include = true;
    }

    root.LunarIcsImport = {
        MAX_CANDIDATES: MAX_CANDIDATES,
        parseEvents: parseEvents,
        parseDate: parseDate,
        mapRule: mapRule,
        readIcs: readIcs,
        setLunar: setLunar,
        currentFields: currentFields,
        isDuplicate: isDuplicate
    };
})(typeof window !== 'undefined' ? window : globalThis);

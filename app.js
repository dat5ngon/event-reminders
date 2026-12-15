// Event Reminders -- state, storage, rendering and UI wiring.
// Depends on lunar.js (LunarCal), events.js (LunarEvents), ics.js (LunarIcs), sync.js.

var STORAGE_KEY = 'event_reminders_data';
var RANGE_KEY = 'event_reminders_range';
var VIEW_KEY = 'event_reminders_view';
var THEME_KEY = 'event_reminders_theme';
var ACCENT_KEY = 'event_reminders_accent';
var DEFAULT_ACCENT = '#ff8794';
var ACCENT_PRESETS = [
    { name: 'Coral', hex: '#ff8794' },
    { name: 'Rose', hex: '#e8577e' },
    { name: 'Orange', hex: '#ff9a5a' },
    { name: 'Gold', hex: '#e6b340' },
    { name: 'Green', hex: '#4cb38a' },
    { name: 'Teal', hex: '#2ab3b1' },
    { name: 'Blue', hex: '#4d8df5' },
    { name: 'Purple', hex: '#9b6ad8' },
    { name: 'Slate', hex: '#6b7a8f' }
];
var EXPORT_YEARS = 10;
var VIEWS = ['calendar', 'list', 'events', 'settings'];
var RANGES = ['this-week', 'next-week', 'this-month', 'next-month'];
var MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var MONTH_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var WEEKDAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
var CATEGORY_LABELS = { personal: 'My event', festival: 'Festival', holiday: 'Holiday', term: 'Solar term', monthly: 'Lunar day' };
var DOT_CATEGORIES = ['personal', 'festival', 'holiday', 'term'];

var state = {
    data: null,
    view: 'calendar',
    range: 'this-week',
    cal: { year: 0, month: 0, selectedJd: 0 },
    editingId: null,
    editor: { calendar: 'lunar', anchorJd: null }
};

var toastTimer = null;

function $(id) {
    return document.getElementById(id);
}

// ══════════════════════════════════════════════════════════════
//  Storage
// ══════════════════════════════════════════════════════════════

function loadData() {
    var raw = null;
    try {
        raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (e) {
        raw = null;
    }
    state.data = LunarEvents.sanitizeData(raw).data;
    var range = localStorage.getItem(RANGE_KEY);
    if (RANGES.indexOf(range) !== -1) state.range = range;
    var view = localStorage.getItem(VIEW_KEY);
    if (VIEWS.indexOf(view) !== -1) state.view = view;
}

function saveData() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
    } catch (e) {
        showToast('Could not save: ' + (e instanceof Error ? e.message : String(e)), 'error');
    }
}

function findEventIndex(id) {
    for (var i = 0; i < state.data.events.length; i++) {
        if (state.data.events[i].id === id) return i;
    }
    return -1;
}

// ══════════════════════════════════════════════════════════════
//  Theme
// ══════════════════════════════════════════════════════════════

function currentTheme() {
    var t = localStorage.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
}

function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem(THEME_KEY, theme);
    } else {
        document.documentElement.removeAttribute('data-theme');
        localStorage.removeItem(THEME_KEY);
    }
}

function currentAccent() {
    var saved = localStorage.getItem(ACCENT_KEY);
    return /^#[0-9a-f]{6}$/i.test(saved || '') ? saved.toLowerCase() : DEFAULT_ACCENT;
}

// Applies and saves the theme color; the default is stored as "no override"
function setAccent(hex) {
    hex = String(hex).toLowerCase();
    if (!applyAccentColor(hex)) return;
    if (hex === DEFAULT_ACCENT) {
        localStorage.removeItem(ACCENT_KEY);
        applyAccentColor(null);
    } else {
        localStorage.setItem(ACCENT_KEY, hex);
    }
    renderAccent();
}

function buildSwatches() {
    var list = $('accent-swatches');
    ACCENT_PRESETS.forEach(function(p) {
        var b = el('button', 'swatch');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-label', p.name);
        b.title = p.name;
        b.setAttribute('data-accent', p.hex);
        b.style.background = p.hex;
        list.appendChild(b);
    });
}

function renderAccent() {
    var accent = currentAccent();
    var isPreset = false;
    var swatches = $('accent-swatches').children;
    for (var i = 0; i < swatches.length; i++) {
        var on = swatches[i].getAttribute('data-accent') === accent;
        if (on) isPreset = true;
        swatches[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }
    $('accent-input').value = accent;
    $('accent-custom').classList.toggle('active', !isPreset);
}

// ══════════════════════════════════════════════════════════════
//  Dates
// ══════════════════════════════════════════════════════════════

function todayJd() {
    var now = new Date();
    return LunarCal.jdFromDate(now.getDate(), now.getMonth() + 1, now.getFullYear());
}

function monthEndJd(year, month) {
    return month === 12 ? LunarCal.jdFromDate(1, 1, year + 1) - 1 : LunarCal.jdFromDate(1, month + 1, year) - 1;
}

// Weeks start on Monday: JDN % 7 === 0 is a Monday
function weekdayIndex(jd) {
    return jd % 7;
}

// Returns { from, to } as Julian day numbers
function rangeBounds(range, today) {
    var weekStart = today - weekdayIndex(today);
    var d = LunarCal.jdToDate(today);
    if (range === 'this-week') return { from: weekStart, to: weekStart + 6 };
    if (range === 'next-week') return { from: weekStart + 7, to: weekStart + 13 };
    var year = d.year;
    var month = d.month;
    if (range === 'next-month') {
        month++;
        if (month > 12) {
            month = 1;
            year++;
        }
    }
    return { from: LunarCal.jdFromDate(1, month, year), to: monthEndJd(year, month) };
}

function formatDate(jd, withYear) {
    var date = LunarCal.jdToDate(jd);
    return WEEKDAY_FULL[weekdayIndex(jd)].substring(0, 3) + ', ' + MONTH_NAMES[date.month - 1] + ' ' + date.day +
        (withYear ? ', ' + date.year : '');
}

function formatRange(bounds) {
    var a = LunarCal.jdToDate(bounds.from);
    var b = LunarCal.jdToDate(bounds.to);
    var left = MONTH_NAMES[a.month - 1] + ' ' + a.day + (a.year !== b.year ? ', ' + a.year : '');
    return left + ' - ' + MONTH_NAMES[b.month - 1] + ' ' + b.day + ', ' + b.year;
}

function ordinal(n) {
    var mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return n + 'th';
    return n + (['th', 'st', 'nd', 'rd'][n % 10] || 'th');
}

function relativeDay(jd, today) {
    var diff = jd - today;
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    return diff > 0 ? 'in ' + diff + ' days' : (-diff) + ' days ago';
}

function shortLunar(lunar) {
    return 'Lunar ' + lunar.day + '/' + lunar.month + (lunar.leap ? ' (leap)' : '');
}

function ruleText(event) {
    if (event.calendar === 'solar') return 'Every year on ' + MONTH_NAMES[event.month - 1] + ' ' + event.day;
    return 'Lunar ' + event.day + '/' + event.month + ' every year' + (event.alsoInLeapMonth ? ', also in the leap month' : '');
}

function groupByJd(occurrences) {
    var map = {};
    occurrences.forEach(function(o) {
        (map[o.jd] = map[o.jd] || []).push(o);
    });
    return map;
}

// ══════════════════════════════════════════════════════════════
//  DOM helpers
// ══════════════════════════════════════════════════════════════

function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
}

function showToast(msg, type) {
    var t = $('toast');
    t.textContent = msg;
    t.className = 'toast show' + (type ? ' ' + type : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function() {
        t.className = 'toast';
    }, 3500);
}

function showConfirmDialog(title, message, onConfirm, okLabel, danger) {
    var modal = $('confirm-modal');
    $('confirm-title').textContent = title;
    $('confirm-message').textContent = message;
    var ok = $('confirm-ok-btn');
    ok.textContent = okLabel || 'OK';
    ok.className = 'btn ' + (danger ? 'btn-danger' : 'btn-primary');
    ok.onclick = function() {
        modal.hidden = true;
        if (onConfirm) onConfirm();
    };
    $('confirm-cancel-btn').onclick = function() {
        modal.hidden = true;
    };
    modal.hidden = false;
    ok.focus();
}

// ══════════════════════════════════════════════════════════════
//  Rendering: today card
// ══════════════════════════════════════════════════════════════

function renderToday() {
    var today = todayJd();
    var date = LunarCal.jdToDate(today);
    var lunar = LunarCal.jdToLunar(today);
    $('today-date').textContent = ordinal(date.day) + ' ' + MONTH_FULL[date.month - 1] + ' ' + date.year;
    $('today-lunar').textContent = WEEKDAY_FULL[weekdayIndex(today)] + '  ·  ' + shortLunar(lunar) + ', ' + LunarCal.canChiYear(lunar.year);
}

// ══════════════════════════════════════════════════════════════
//  Rendering: calendar view
// ══════════════════════════════════════════════════════════════

function buildMonthStrip() {
    var strip = $('month-strip');
    MONTH_NAMES.forEach(function(name, i) {
        var b = el('button', null, name.toUpperCase());
        b.type = 'button';
        b.setAttribute('data-month', String(i + 1));
        strip.appendChild(b);
    });
}

function selectDay(jd) {
    var d = LunarCal.jdToDate(jd);
    state.cal = { year: d.year, month: d.month, selectedJd: jd };
    renderCalendar();
}

// Moves the calendar to another month; keeps today selected if it is in that month, else the 1st
function showMonth(year, month) {
    var today = todayJd();
    var t = LunarCal.jdToDate(today);
    selectDay(t.year === year && t.month === month ? today : LunarCal.jdFromDate(1, month, year));
}

function renderCalendar() {
    var cal = state.cal;
    var today = todayJd();
    $('cal-year').textContent = String(cal.year);
    var months = $('month-strip').children;
    for (var i = 0; i < months.length; i++) {
        var active = Number(months[i].getAttribute('data-month')) === cal.month;
        months[i].classList.toggle('active', active);
        months[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }

    var first = LunarCal.jdFromDate(1, cal.month, cal.year);
    var last = monthEndJd(cal.year, cal.month);
    var monthEvents = LunarEvents.occurrences(state.data, first, last);
    var byJd = groupByJd(monthEvents);
    var showMonthly = state.data.settings.show.monthly;

    var grid = $('cal-grid');
    grid.replaceChildren();
    for (var b = 0; b < weekdayIndex(first); b++) grid.appendChild(el('span', 'cell blank'));

    for (var jd = first; jd <= last; jd++) {
        var date = LunarCal.jdToDate(jd);
        var lunar = LunarCal.jdToLunar(jd);
        var events = byJd[jd] || [];
        var cell = el('button', 'cell');
        cell.type = 'button';
        cell.setAttribute('data-jd', String(jd));
        if (weekdayIndex(jd) === 6) cell.classList.add('sunday');
        if (jd === today) cell.classList.add('today');
        if (jd === cal.selectedJd) {
            cell.classList.add('selected');
            cell.setAttribute('aria-current', 'date');
        }
        cell.appendChild(el('span', 'num', String(date.day)));
        var lunarText = lunar.day === 1 ? lunar.day + '/' + lunar.month + (lunar.leap ? 'N' : '') : String(lunar.day);
        var marked = showMonthly && (lunar.day === 1 || lunar.day === 15);
        cell.appendChild(el('span', 'lunar' + (marked ? ' mark' : ''), lunarText));

        var dots = el('span', 'dots');
        DOT_CATEGORIES.forEach(function(cat) {
            var has = events.some(function(o) { return o.category === cat; });
            if (has && dots.children.length < 3) dots.appendChild(el('i', 'cat-' + cat));
        });
        cell.appendChild(dots);

        var titles = events.map(function(o) { return o.title; }).join(', ');
        cell.setAttribute('aria-label', formatDate(jd, true) + ', ' + shortLunar(lunar) + (titles ? ', ' + titles : ''));
        grid.appendChild(cell);
    }
    renderDayPanel(byJd[cal.selectedJd] || []);
    renderLaterEvents(monthEvents.filter(function(o) { return o.jd > cal.selectedJd; }));
}

// Events of the shown month after the selected day, with how far they are from today
function renderLaterEvents(events) {
    var today = todayJd();
    var list = $('later-events');
    list.replaceChildren();
    $('later-label').textContent = events.length ? 'Later in ' + MONTH_FULL[state.cal.month - 1] : '';
    events.forEach(function(o) {
        var li = el('li');
        var b = el('button', 'later-item' + (o.category === 'monthly' ? ' minor' : ''));
        b.type = 'button';
        b.setAttribute('data-jd', String(o.jd));
        var main = el('span', 'later-main');
        main.appendChild(el('span', 'later-title', o.title));
        main.appendChild(el('span', 'later-date', formatDate(o.jd, false) + '  ·  ' + shortLunar(o.lunar)));
        b.appendChild(main);
        b.appendChild(el('span', 'later-rel', relativeDay(o.jd, today)));
        li.appendChild(b);
        list.appendChild(li);
    });
}

function renderDayPanel(events) {
    var jd = state.cal.selectedJd;
    var date = LunarCal.jdToDate(jd);
    var lunar = LunarCal.jdToLunar(jd);
    var today = todayJd();
    $('sel-weekday').textContent = jd === today ? 'Today, ' + WEEKDAY_FULL[weekdayIndex(jd)] : WEEKDAY_FULL[weekdayIndex(jd)];
    $('sel-date').textContent = MONTH_FULL[date.month - 1] + ' ' + ordinal(date.day);
    $('sel-lunar').textContent = shortLunar(lunar) + ', ' + LunarCal.canChiYear(lunar.year) +
        (jd !== today ? '  ·  ' + relativeDay(jd, today) : '');

    var list = $('sel-events');
    list.replaceChildren();
    if (events.length === 0) {
        list.appendChild(el('li', 'none', 'No events'));
        return;
    }
    events.forEach(function(o) {
        var li = el('li');
        var main = el(o.eventId ? 'button' : 'span', 'title');
        if (o.eventId) {
            main.type = 'button';
            main.setAttribute('data-event-id', o.eventId);
        }
        main.appendChild(document.createTextNode(o.title));
        if (o.notes) main.appendChild(el('span', 'notes', o.notes));
        li.appendChild(main);
        li.appendChild(el('span', 'kind', CATEGORY_LABELS[o.category]));
        list.appendChild(li);
    });
}

// ══════════════════════════════════════════════════════════════
//  Rendering: list view
// ══════════════════════════════════════════════════════════════

function renderList() {
    var today = todayJd();
    var bounds = rangeBounds(state.range, today);
    var segs = document.querySelectorAll('.seg[data-range]');
    for (var i = 0; i < segs.length; i++) {
        var active = segs[i].getAttribute('data-range') === state.range;
        segs[i].classList.toggle('active', active);
        segs[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    $('range-label').textContent = 'Upcoming events  ·  ' + formatRange(bounds);

    var list = $('upcoming-list');
    list.replaceChildren();
    var occurrences = LunarEvents.occurrences(state.data, bounds.from, bounds.to);
    if (occurrences.length === 0) {
        list.appendChild(el('p', 'empty', 'Nothing in this range.'));
        return;
    }

    var groupJd = null;
    var highlighted = false;
    occurrences.forEach(function(o) {
        var past = o.jd < today;
        if (o.jd !== groupJd) {
            groupJd = o.jd;
            var head = el('div', 'tl-day' + (past ? ' past' : ''));
            head.appendChild(el('span', 'd', formatDate(o.jd, false)));
            head.appendChild(el('span', 'rel', relativeDay(o.jd, today)));
            head.appendChild(el('span', null, shortLunar(o.lunar)));
            list.appendChild(head);
        }
        var item = el(o.eventId ? 'button' : 'div', 'tl-item' + (o.category === 'monthly' ? ' cat-monthly-row' : '') + (past ? ' past' : ''));
        if (o.eventId) {
            item.type = 'button';
            item.setAttribute('data-event-id', o.eventId);
        }
        // Highlight the next personal or festival event, like a "next up" marker
        if (!highlighted && !past && o.category !== 'monthly') {
            item.classList.add('highlight');
            highlighted = true;
        }
        item.appendChild(el('i', 'dot cat-' + o.category));
        var body = el('span', 'tl-body');
        body.appendChild(el('span', 'tl-title', o.title));
        body.appendChild(el('span', 'tl-sub', o.notes || CATEGORY_LABELS[o.category]));
        item.appendChild(body);
        list.appendChild(item);
    });
}

// ══════════════════════════════════════════════════════════════
//  Rendering: my events, settings
// ══════════════════════════════════════════════════════════════

function renderEvents() {
    var list = $('event-list');
    list.replaceChildren();
    if (state.data.events.length === 0) {
        list.appendChild(el('p', 'empty', 'No events yet. Tap + to add death anniversaries, birthdays and other dates.'));
        return;
    }
    var today = todayJd();
    var rows = state.data.events.map(function(event) {
        return { event: event, next: LunarEvents.nextOccurrence(event, today) };
    });
    rows.sort(function(a, b) {
        return (a.next ? a.next.jd : Infinity) - (b.next ? b.next.jd : Infinity);
    });
    rows.forEach(function(row) {
        var item = el('button', 'event-row');
        item.type = 'button';
        item.setAttribute('data-event-id', row.event.id);
        item.appendChild(el('i', 'dot cat-personal'));
        var body = el('span');
        body.appendChild(el('span', 'event-title', row.event.title));
        body.appendChild(el('span', 'event-rule', ruleText(row.event)));
        body.appendChild(el('span', 'event-next', row.next
            ? 'Next: ' + formatDate(row.next.jd, true) + ' (' + relativeDay(row.next.jd, today) + ')'
            : 'No date in the next year'));
        item.appendChild(body);
        list.appendChild(item);
    });
}

function renderSettings() {
    var boxes = document.querySelectorAll('input[data-show]');
    for (var i = 0; i < boxes.length; i++) {
        boxes[i].checked = state.data.settings.show[boxes[i].getAttribute('data-show')];
    }
    $('language-select').value = state.data.settings.language;
    $('theme-select').value = currentTheme();
    renderAccent();
    $('feed-vi').textContent = new URL('holidays.ics', location.href).href;
    $('feed-en').textContent = new URL('holidays-en.ics', location.href).href;
}

// Re-renders everything that depends on events or settings
function renderAll() {
    renderToday();
    renderCalendar();
    renderList();
    renderEvents();
    renderSettings();
}

function showView(name) {
    state.view = name;
    localStorage.setItem(VIEW_KEY, name);
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
        var active = tabs[i].getAttribute('data-view') === name;
        tabs[i].classList.toggle('active', active);
        tabs[i].setAttribute('aria-selected', active ? 'true' : 'false');
    }
    VIEWS.forEach(function(v) {
        $('view-' + v).hidden = v !== name;
    });
    $('today-card').hidden = name !== 'list' && name !== 'events';
}

// ══════════════════════════════════════════════════════════════
//  Event editor
// ══════════════════════════════════════════════════════════════

function selectedCalendar() {
    return document.querySelector('input[name="ev-calendar"]:checked').value;
}

function fillSelect(select, options, value) {
    select.replaceChildren();
    options.forEach(function(opt) {
        var o = el('option', null, opt.label);
        o.value = String(opt.value);
        select.appendChild(o);
    });
    var values = options.map(function(o) { return o.value; });
    select.value = String(values.indexOf(value) !== -1 ? value : values[values.length - 1]);
}

function refreshEditorOptions(day, month) {
    var calendar = selectedCalendar();
    var months = [];
    for (var m = 1; m <= 12; m++) {
        var label = calendar === 'lunar'
            ? String(m) + (m === 1 ? ' (Giêng)' : m === 12 ? ' (Chạp)' : '')
            : MONTH_NAMES[m - 1];
        months.push({ value: m, label: label });
    }
    fillSelect($('ev-month'), months, month);
    var chosenMonth = Number($('ev-month').value);
    // Solar Feb allows 29: it moves to Feb 28 in common years
    var maxDay = calendar === 'lunar' ? 30 : new Date(Date.UTC(2024, chosenMonth, 0)).getUTCDate();
    var days = [];
    for (var d = 1; d <= maxDay; d++) days.push({ value: d, label: String(d) });
    fillSelect($('ev-day'), days, day);
    $('ev-leap-row').hidden = calendar !== 'lunar';
    updateEditorPreview();
}

function editorFields(id) {
    return {
        id: id,
        title: $('ev-title').value,
        calendar: selectedCalendar(),
        month: Number($('ev-month').value),
        day: Number($('ev-day').value),
        alsoInLeapMonth: $('ev-leap').checked,
        notes: $('ev-notes').value
    };
}

function updateEditorPreview() {
    var fields = editorFields(state.editingId || 'preview');
    fields.title = fields.title || 'preview';
    var event = LunarEvents.sanitizeEvent(fields);
    var today = todayJd();
    var next = event ? LunarEvents.nextOccurrence(event, today) : null;
    $('ev-preview').textContent = next
        ? 'Next: ' + formatDate(next.jd, true) + ' (' + relativeDay(next.jd, today) + ')' +
          (event.calendar === 'solar' ? ', ' + shortLunar(next.lunar) : '')
        : '';
}

// The day (JD) the editor's current day/month stand for: the day the form was opened from while the
// fields still match it, otherwise the next occurrence of the fields in the given calendar
function editorAnchorJd(calendar, day, month) {
    var anchor = state.editor.anchorJd;
    if (anchor) {
        var a = calendar === 'lunar' ? LunarCal.jdToLunar(anchor) : LunarCal.jdToDate(anchor);
        if (a.day === day && a.month === month) return anchor;
    }
    var event = LunarEvents.sanitizeEvent({ id: 'convert', title: 'convert', calendar: calendar, month: month, day: day });
    var next = event ? LunarEvents.nextOccurrence(event, todayJd()) : null;
    return next ? next.jd : null;
}

// Lunar <-> Solar switch: keep the same real day instead of the same numbers
function onCalendarSwitch() {
    var from = state.editor.calendar;
    var to = selectedCalendar();
    var day = Number($('ev-day').value);
    var month = Number($('ev-month').value);
    state.editor.calendar = to;
    if (from === to) return;
    var jd = editorAnchorJd(from, day, month);
    if (!jd) {
        refreshEditorOptions(day, month);
        return;
    }
    var target = to === 'lunar' ? LunarCal.jdToLunar(jd) : LunarCal.jdToDate(jd);
    state.editor.anchorJd = jd;
    refreshEditorOptions(target.day, target.month);
    $('ev-convert-hint').textContent = 'Converted from ' + (from === 'lunar' ? 'lunar ' + day + '/' + month : MONTH_NAMES[month - 1] + ' ' + day) +
        ' (' + formatDate(jd, true) + ')' + (target.leap ? ', a leap month' : '');
}

// Opens the editor for an existing event, or for a new one prefilled with the lunar date of forJd
function openEditor(id, forJd) {
    var event = id ? state.data.events[findEventIndex(id)] : null;
    var calendar = event ? event.calendar : 'lunar';
    var day = 1;
    var month = 1;
    if (event) {
        day = event.day;
        month = event.month;
    } else if (forJd) {
        var lunar = LunarCal.jdToLunar(forJd);
        day = lunar.day;
        month = lunar.month;
    }
    state.editingId = event ? event.id : null;
    state.editor = { calendar: calendar, anchorJd: event ? null : (forJd || null) };
    $('ev-convert-hint').textContent = '';
    $('event-modal-title').textContent = event ? 'Edit event' : 'Add event';
    $('ev-title').value = event ? event.title : '';
    $('ev-notes').value = event ? event.notes : '';
    $('ev-leap').checked = event ? event.alsoInLeapMonth : false;
    var radios = document.querySelectorAll('input[name="ev-calendar"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === calendar;
    $('ev-delete').hidden = !event;
    $('ev-error').textContent = '';
    refreshEditorOptions(day, month);
    $('event-modal').hidden = false;
    $('ev-title').focus();
}

function closeEditor() {
    $('event-modal').hidden = true;
    state.editingId = null;
}

function saveEditor(e) {
    e.preventDefault();
    if (!$('ev-title').value.trim()) {
        $('ev-error').textContent = 'Enter a title.';
        $('ev-title').focus();
        return;
    }
    var event = LunarEvents.sanitizeEvent(editorFields(state.editingId || LunarEvents.newEventId()));
    if (!event) {
        $('ev-error').textContent = 'Check the title and date.';
        return;
    }
    var index = findEventIndex(event.id);
    if (index === -1) state.data.events.push(event);
    else state.data.events[index] = event;
    saveData();
    closeEditor();
    renderAll();
    showToast('Saved "' + event.title + '"', 'success');
}

function deleteEditing() {
    var index = findEventIndex(state.editingId);
    if (index === -1) return;
    var event = state.data.events[index];
    showConfirmDialog('Delete event', 'Delete "' + event.title + '"?', function() {
        state.data.events.splice(findEventIndex(event.id), 1);
        saveData();
        closeEditor();
        renderAll();
        showToast('Deleted "' + event.title + '"');
    }, 'Delete', true);
}

// ══════════════════════════════════════════════════════════════
//  Export and copy
// ══════════════════════════════════════════════════════════════

function exportIcs() {
    var includeBuiltIns = $('export-builtins').checked;
    if (!includeBuiltIns && state.data.events.length === 0) {
        showToast('No events to export. Add some under My events.', 'error');
        return;
    }
    // Personal events are always exported; built-ins follow the Show settings when included
    var settings = {
        language: state.data.settings.language,
        show: includeBuiltIns
            ? Object.assign({}, state.data.settings.show, { personal: true })
            : { personal: true, festival: false, holiday: false, term: false, monthly: false }
    };
    var year = LunarCal.jdToDate(todayJd()).year;
    var occurrences = LunarEvents.occurrences(
        { settings: settings, events: state.data.events },
        LunarCal.jdFromDate(1, 1, year),
        LunarCal.jdFromDate(31, 12, year + EXPORT_YEARS)
    );
    var ics = LunarIcs.buildCalendar(occurrences, { name: 'Event Reminders', language: settings.language, now: new Date() });
    var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = el('a');
    a.href = url;
    a.download = 'event-reminders.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
    showToast('Downloaded ' + occurrences.length + ' events (' + year + '-' + (year + EXPORT_YEARS) + ')', 'success');
}

function copyText(id) {
    var text = $(id).textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function() {
            showToast('Copied', 'success');
        }).catch(function() {
            showToast('Copy failed. Select the link and copy it manually.', 'error');
        });
    } else {
        showToast('Copy is not available here. Select the link and copy it manually.', 'error');
    }
}

// ══════════════════════════════════════════════════════════════
//  Wiring
// ══════════════════════════════════════════════════════════════

function onEventClick(e) {
    var target = e.target.closest('[data-event-id]');
    if (target) openEditor(target.getAttribute('data-event-id'));
}

function wireEvents() {
    document.querySelector('.tabs').addEventListener('click', function(e) {
        var tab = e.target.closest('.tab');
        if (tab) showView(tab.getAttribute('data-view'));
    });

    // Calendar
    $('cal-grid').addEventListener('click', function(e) {
        var cell = e.target.closest('.cell[data-jd]');
        if (cell) selectDay(Number(cell.getAttribute('data-jd')));
    });
    $('month-strip').addEventListener('click', function(e) {
        var b = e.target.closest('[data-month]');
        if (b) showMonth(state.cal.year, Number(b.getAttribute('data-month')));
    });
    $('year-prev').addEventListener('click', function() { showMonth(state.cal.year - 1, state.cal.month); });
    $('year-next').addEventListener('click', function() { showMonth(state.cal.year + 1, state.cal.month); });
    $('today-btn').addEventListener('click', function() { selectDay(todayJd()); });
    $('sel-events').addEventListener('click', onEventClick);
    $('later-events').addEventListener('click', function(e) {
        var item = e.target.closest('[data-jd]');
        if (item) selectDay(Number(item.getAttribute('data-jd')));
    });

    // List
    document.querySelector('#view-list .segmented').addEventListener('click', function(e) {
        var seg = e.target.closest('.seg');
        if (!seg) return;
        state.range = seg.getAttribute('data-range');
        localStorage.setItem(RANGE_KEY, state.range);
        renderList();
    });
    $('upcoming-list').addEventListener('click', onEventClick);
    $('event-list').addEventListener('click', onEventClick);

    // Add buttons: today card adds for today, day panel for the selected day
    var adds = document.querySelectorAll('[data-add-event]');
    for (var a = 0; a < adds.length; a++) {
        adds[a].addEventListener('click', function(e) {
            var inPanel = e.currentTarget.classList.contains('panel-add');
            openEditor(null, inPanel ? state.cal.selectedJd : todayJd());
        });
    }

    // Editor
    $('event-form').addEventListener('submit', saveEditor);
    $('ev-cancel').addEventListener('click', closeEditor);
    $('ev-delete').addEventListener('click', deleteEditing);
    var radios = document.querySelectorAll('input[name="ev-calendar"]');
    for (var i = 0; i < radios.length; i++) {
        radios[i].addEventListener('change', onCalendarSwitch);
    }
    // Picking another day or month by hand makes the "Converted from" hint stale
    $('ev-month').addEventListener('change', function() {
        $('ev-convert-hint').textContent = '';
        refreshEditorOptions(Number($('ev-day').value), Number($('ev-month').value));
    });
    $('ev-day').addEventListener('change', function() {
        $('ev-convert-hint').textContent = '';
        updateEditorPreview();
    });
    $('ev-leap').addEventListener('change', updateEditorPreview);
    $('event-modal').addEventListener('click', function(e) {
        if (e.target === $('event-modal')) closeEditor();
    });
    document.addEventListener('keydown', function(e) {
        if (e.key !== 'Escape') return;
        if (!$('confirm-modal').hidden) $('confirm-modal').hidden = true;
        else if (!$('event-modal').hidden) closeEditor();
    });

    // Settings
    var boxes = document.querySelectorAll('input[data-show]');
    for (var j = 0; j < boxes.length; j++) {
        boxes[j].addEventListener('change', function(e) {
            state.data.settings.show[e.target.getAttribute('data-show')] = e.target.checked;
            saveData();
            renderAll();
        });
    }
    $('language-select').addEventListener('change', function(e) {
        state.data.settings.language = e.target.value === 'en' ? 'en' : 'vi';
        saveData();
        renderAll();
    });
    $('theme-select').addEventListener('change', function(e) {
        applyTheme(e.target.value);
    });
    $('accent-swatches').addEventListener('click', function(e) {
        var swatch = e.target.closest('[data-accent]');
        if (swatch) setAccent(swatch.getAttribute('data-accent'));
    });
    // "input" fires while dragging in the picker, so the page previews the color live
    $('accent-input').addEventListener('input', function(e) {
        setAccent(e.target.value);
    });
    $('backup-btn').addEventListener('click', syncExport);
    $('restore-btn').addEventListener('click', syncImport);
    $('export-btn').addEventListener('click', exportIcs);
    document.querySelector('#view-settings').addEventListener('click', function(e) {
        var btn = e.target.closest('[data-copy]');
        if (btn) copyText(btn.getAttribute('data-copy'));
    });

    // Refresh "Today" and relative labels when the app comes back after midnight
    document.addEventListener('visibilitychange', function() {
        if (!document.hidden) {
            renderToday();
            renderCalendar();
            renderList();
        }
    });
}

function init() {
    loadData();
    buildMonthStrip();
    buildSwatches();
    var today = LunarCal.jdToDate(todayJd());
    state.cal = { year: today.year, month: today.month, selectedJd: todayJd() };
    wireEvents();
    renderAll();
    showView(state.view);
}

init();

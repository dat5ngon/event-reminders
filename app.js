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
    editor: { repeat: 'yearly', calendar: 'lunar', anchorJd: null }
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

// 'YYYY-MM-DD' -> 'Dec 8, 2026'
function isoLabel(iso) {
    var d = LunarCal.jdToDate(LunarEvents.isoToJd(iso));
    return MONTH_NAMES[d.month - 1] + ' ' + d.day + ', ' + d.year;
}

function ruleText(event) {
    var limits = (event.startDate ? ', from ' + isoLabel(event.startDate) : '') + (event.endDate ? ', until ' + isoLabel(event.endDate) : '');
    return baseRuleText(event) + limits;
}

function baseRuleText(event) {
    var lunar = event.calendar === 'lunar';
    if (event.repeat === 'weekly') return 'Every ' + WEEKDAY_FULL[event.weekday];
    if (event.repeat === 'monthly') return lunar ? 'Lunar day ' + event.day + ' of every month' : 'Day ' + event.day + ' of every month';
    if (event.repeat === 'once') {
        return lunar
            ? 'Once, lunar ' + event.day + '/' + event.month + (event.leap ? ' (leap)' : '') + '/' + event.year
            : 'Once, ' + MONTH_NAMES[event.month - 1] + ' ' + event.day + ', ' + event.year;
    }
    if (!lunar) return 'Every year on ' + MONTH_NAMES[event.month - 1] + ' ' + event.day;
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
    // nextJd: the coming date (any distance for one-time events), or null when there is none
    var rows = state.data.events.map(function(event) {
        var nextJd;
        if (event.repeat === 'once') {
            var onceJd = LunarEvents.onceJd(event);
            nextJd = onceJd !== null && onceJd >= today ? onceJd : null;
        } else {
            var next = LunarEvents.nextOccurrence(event, today);
            nextJd = next ? next.jd : null;
        }
        return { event: event, nextJd: nextJd };
    });
    rows.sort(function(a, b) {
        return (a.nextJd === null ? Infinity : a.nextJd) - (b.nextJd === null ? Infinity : b.nextJd);
    });
    rows.forEach(function(row) {
        var item = el('button', 'event-row');
        item.type = 'button';
        item.setAttribute('data-event-id', row.event.id);
        item.appendChild(el('i', 'dot cat-personal'));
        var body = el('span');
        body.appendChild(el('span', 'event-title', row.event.title));
        body.appendChild(el('span', 'event-rule', ruleText(row.event)));
        var nextText;
        if (row.nextJd !== null) {
            nextText = 'Next: ' + formatDate(row.nextJd, true) + ' (' + relativeDay(row.nextJd, today) + ')';
        } else if (row.event.repeat === 'once') {
            nextText = 'Passed: ' + formatDate(LunarEvents.onceJd(row.event), true);
        } else if (row.event.endDate && LunarEvents.isoToJd(row.event.endDate) < today) {
            nextText = 'Ended on ' + isoLabel(row.event.endDate);
        } else {
            nextText = 'No date in the next year';
        }
        body.appendChild(el('span', 'event-next' + (row.nextJd !== null ? '' : ' muted'), nextText));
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

function selectedRepeat() {
    return document.querySelector('input[name="ev-repeat"]:checked').value;
}

function setRadio(name, value) {
    var radios = document.querySelectorAll('input[name="' + name + '"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === value;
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

function solarDaysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// Current values of the date fields; fields hidden for the current repeat keep their last value
function readEditorValues() {
    return {
        weekday: Number($('ev-weekday').value),
        day: Number($('ev-day').value),
        month: Number($('ev-month').value),
        year: Number($('ev-year').value),
        leap: $('ev-leap').checked
    };
}

// Values that put the editor on day jd for the given repeat and calendar
function valuesFromJd(jd, repeat, calendar) {
    var lunar = LunarCal.jdToLunar(jd);
    var target = calendar === 'lunar' ? lunar : LunarCal.jdToDate(jd);
    return {
        weekday: weekdayIndex(jd),
        day: target.day,
        month: target.month,
        year: target.year,
        leap: calendar === 'lunar' && repeat === 'once' && lunar.leap
    };
}

// Shows the fields the repeat needs and refills the selects, keeping v where it is still valid
function refreshEditorOptions(v) {
    var repeat = selectedRepeat();
    var calendar = selectedCalendar();
    var lunar = calendar === 'lunar';
    $('ev-calendar-row').hidden = repeat === 'weekly';
    $('ev-weekday-row').hidden = repeat !== 'weekly';
    $('ev-day-row').hidden = repeat === 'weekly';
    $('ev-month-row').hidden = repeat === 'weekly' || repeat === 'monthly';
    $('ev-year-row').hidden = repeat !== 'once';
    $('ev-limits-row').hidden = repeat === 'once';

    fillSelect($('ev-weekday'), WEEKDAY_FULL.map(function(name, i) { return { value: i, label: name }; }), v.weekday);

    var thisYear = LunarCal.jdToDate(todayJd()).year;
    var years = [];
    var firstYear = Math.min(thisYear - 5, v.year || thisYear);
    var lastYear = Math.max(thisYear + 30, v.year || thisYear);
    for (var y = firstYear; y <= lastYear; y++) years.push({ value: y, label: String(y) });
    fillSelect($('ev-year'), years, v.year || thisYear);
    var year = Number($('ev-year').value);

    var months = [];
    for (var m = 1; m <= 12; m++) {
        months.push({ value: m, label: lunar ? String(m) + (m === 1 ? ' (Giêng)' : m === 12 ? ' (Chạp)' : '') : MONTH_NAMES[m - 1] });
    }
    fillSelect($('ev-month'), months, v.month);
    var month = Number($('ev-month').value);

    // Leap option: yearly lunar repeats in the leap month too; a one-time lunar date can be in the leap month
    var leapRow = $('ev-leap-row');
    if (lunar && repeat === 'yearly') {
        leapRow.hidden = false;
        $('ev-leap-label').textContent = 'Also in the leap month when the year has one';
        $('ev-leap').checked = v.leap;
    } else if (lunar && repeat === 'once' && LunarCal.leapMonthOf(year) === month) {
        leapRow.hidden = false;
        $('ev-leap-label').textContent = year + ' has two month ' + month + 's: use the leap (second) one';
        $('ev-leap').checked = v.leap;
    } else {
        leapRow.hidden = true;
        $('ev-leap').checked = false;
    }

    var maxDay;
    if (repeat === 'monthly') maxDay = lunar ? 30 : 31;
    else if (repeat === 'yearly') maxDay = lunar ? 30 : solarDaysInMonth(2024, month); // Feb 29 moves to Feb 28 in common years
    else maxDay = lunar ? LunarEvents.lunarMonthLength(year, month, $('ev-leap').checked) : solarDaysInMonth(year, month);
    var days = [];
    for (var d = 1; d <= maxDay; d++) days.push({ value: d, label: String(d) });
    fillSelect($('ev-day'), days, v.day);
    updateEditorPreview();
}

// Event fields from the form; repeat and calendar can be overridden to read the form as it was before a switch
function editorFields(id, repeat, calendar) {
    var v = readEditorValues();
    var fields = {
        id: id,
        title: $('ev-title').value,
        repeat: repeat || selectedRepeat(),
        calendar: calendar || selectedCalendar(),
        notes: $('ev-notes').value
    };
    if (fields.repeat === 'weekly') fields.weekday = v.weekday;
    if (fields.repeat !== 'weekly') fields.day = v.day;
    if (fields.repeat === 'yearly' || fields.repeat === 'once') fields.month = v.month;
    if (fields.repeat === 'yearly') fields.alsoInLeapMonth = v.leap;
    if (fields.repeat === 'once') {
        fields.year = v.year;
        fields.leap = v.leap;
    } else {
        // Empty inputs mean no limit
        fields.startDate = $('ev-start').value;
        fields.endDate = $('ev-end').value;
    }
    return fields;
}

function updateEditorPreview() {
    var fields = editorFields(state.editingId || 'preview');
    fields.title = fields.title || 'preview';
    var event = LunarEvents.sanitizeEvent(fields);
    var today = todayJd();
    var next = event ? LunarEvents.nextOccurrence(event, today) : null;
    var text = '';
    if (next) {
        text = 'Next: ' + formatDate(next.jd, true) + ' (' + relativeDay(next.jd, today) + ')' +
            (event.calendar === 'lunar' ? '' : ', ' + shortLunar(next.lunar));
    } else if (event && event.repeat === 'once') {
        var past = LunarEvents.onceJd(event);
        if (past !== null) text = 'This date has passed: ' + formatDate(past, true) + ' (' + relativeDay(past, today) + ')';
    }
    $('ev-preview').textContent = text;
}

// The day (JD) the form stands for, read as repeat/calendar: the day it was opened from while the
// fields still fall on it, otherwise the next occurrence (or the date itself for a past one-time event)
function editorAnchorJd(repeat, calendar) {
    var fields = editorFields('anchor', repeat, calendar);
    fields.title = 'anchor';
    var event = LunarEvents.sanitizeEvent(fields);
    if (!event) return null;
    var anchor = state.editor.anchorJd;
    if (anchor && LunarEvents.occursOn(event, anchor)) return anchor;
    if (event.repeat === 'once') return LunarEvents.onceJd(event);
    var next = LunarEvents.nextOccurrence(event, todayJd());
    return next ? next.jd : null;
}

function describeDate(v, repeat, calendar) {
    if (repeat === 'monthly') return (calendar === 'lunar' ? 'lunar day ' : 'day ') + v.day;
    if (calendar === 'lunar') return 'lunar ' + v.day + '/' + v.month + (repeat === 'once' ? '/' + v.year : '');
    return MONTH_NAMES[v.month - 1] + ' ' + v.day + (repeat === 'once' ? ', ' + v.year : '');
}

// Repeat or Lunar/Solar switch: keep the same real day instead of the same numbers
function onEditorModeSwitch() {
    var from = { repeat: state.editor.repeat, calendar: state.editor.calendar };
    var to = { repeat: selectedRepeat(), calendar: selectedCalendar() };
    if (from.repeat === to.repeat && from.calendar === to.calendar) return;
    var before = readEditorValues();
    var jd = editorAnchorJd(from.repeat, from.calendar);
    state.editor.repeat = to.repeat;
    state.editor.calendar = to.calendar;
    $('ev-convert-hint').textContent = '';
    if (jd === null) {
        refreshEditorOptions(before);
        return;
    }
    state.editor.anchorJd = jd;
    var v = valuesFromJd(jd, to.repeat, to.calendar);
    // Keep the yearly leap-month choice when only the repeat changes
    if (to.repeat === 'yearly' && from.calendar === to.calendar && from.repeat === 'yearly') v.leap = before.leap;
    refreshEditorOptions(v);
    if (from.calendar !== to.calendar && from.repeat !== 'weekly' && to.repeat !== 'weekly') {
        // A one-time date already names the day, so the "(Tue, Dec 15, 2026)" part would repeat it
        $('ev-convert-hint').textContent = 'Converted from ' + describeDate(before, from.repeat, from.calendar) +
            (from.repeat === 'once' ? '' : ' (' + formatDate(jd, true) + ')') +
            (LunarCal.jdToLunar(jd).leap && to.calendar === 'lunar' ? ', a leap month' : '');
    }
}

// Opens the editor for an existing event, or for a new yearly lunar one on day forJd (default today)
function openEditor(id, forJd) {
    var event = id ? state.data.events[findEventIndex(id)] : null;
    var repeat = event ? event.repeat : 'yearly';
    var calendar = event ? event.calendar : 'lunar';
    var values;
    if (event) {
        values = {
            weekday: event.weekday || 0,
            day: event.day || 1,
            month: event.month || 1,
            year: event.year || LunarCal.jdToDate(todayJd()).year,
            leap: event.repeat === 'once' ? event.leap : event.alsoInLeapMonth === true
        };
        // Weekly events have no calendar; lunar is preselected in case the repeat is switched
        if (event.repeat === 'weekly') calendar = 'lunar';
    } else {
        values = valuesFromJd(forJd || todayJd(), repeat, calendar);
    }
    state.editingId = event ? event.id : null;
    state.editor = { repeat: repeat, calendar: calendar, anchorJd: event ? null : (forJd || todayJd()) };
    $('ev-convert-hint').textContent = '';
    $('event-modal-title').textContent = event ? 'Edit event' : 'Add event';
    $('ev-title').value = event ? event.title : '';
    $('ev-notes').value = event ? event.notes : '';
    $('ev-start').value = event && event.startDate ? event.startDate : '';
    $('ev-end').value = event && event.endDate ? event.endDate : '';
    setRadio('ev-repeat', repeat);
    setRadio('ev-calendar', calendar);
    $('ev-delete').hidden = !event;
    $('ev-error').textContent = '';
    refreshEditorOptions(values);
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
    var fields = editorFields(state.editingId || LunarEvents.newEventId());
    if (fields.startDate && fields.endDate && fields.endDate < fields.startDate) {
        $('ev-error').textContent = 'The end date is before the start date.';
        return;
    }
    var event = LunarEvents.sanitizeEvent(fields);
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
    // Personal events are always exported; built-ins follow the Show settings when included.
    // Solar and weekly repeats become one repeating entry each; lunar dates are listed day by day.
    var settings = {
        language: state.data.settings.language,
        show: includeBuiltIns
            ? state.data.settings.show
            : { personal: true, festival: false, holiday: false, term: false, monthly: false }
    };
    var year = LunarCal.jdToDate(todayJd()).year;
    var entries = LunarEvents.exportEntries(
        { settings: settings, events: state.data.events },
        LunarCal.jdFromDate(1, 1, year),
        LunarCal.jdFromDate(31, 12, year + EXPORT_YEARS)
    );
    var series = entries.filter(function(o) { return o.rrule; }).length;
    var ics = LunarIcs.buildCalendar(entries, { name: 'Event Reminders', language: settings.language, now: new Date() });
    var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = el('a');
    a.href = url;
    a.download = 'event-reminders.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
    showToast('Downloaded ' + entries.length + ' entries' + (series ? ', ' + series + ' repeating' : '') +
        ' (' + year + '-' + (year + EXPORT_YEARS) + ')', 'success');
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
    var radios = document.querySelectorAll('input[name="ev-calendar"], input[name="ev-repeat"]');
    for (var i = 0; i < radios.length; i++) {
        radios[i].addEventListener('change', onEditorModeSwitch);
    }
    // Picking a date by hand makes the "Converted from" hint stale; month, year and leap change the day list
    ['ev-month', 'ev-year', 'ev-leap'].forEach(function(id) {
        $(id).addEventListener('change', function() {
            $('ev-convert-hint').textContent = '';
            refreshEditorOptions(readEditorValues());
        });
    });
    ['ev-day', 'ev-weekday', 'ev-start', 'ev-end'].forEach(function(id) {
        $(id).addEventListener('change', function() {
            $('ev-convert-hint').textContent = '';
            updateEditorPreview();
        });
    });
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

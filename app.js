// Event Reminders -- state, storage, rendering and UI wiring.
// Depends on lunar.js (LunarCal), events.js (LunarEvents), ics.js (LunarIcs), sync.js.

var STORAGE_KEY = 'event_reminders_data';
var RANGE_KEY = 'event_reminders_range';
var VIEW_KEY = 'event_reminders_view';
var THEME_KEY = 'event_reminders_theme';
var ACCENT_KEY = 'event_reminders_accent';
// Backup state on this device: time of the last Drive backup, and whether data changed since
var LAST_BACKUP_KEY = 'event_reminders_last_backup';
var DIRTY_KEY = 'event_reminders_dirty';
// Daily notification on this device: '1' when on, and the JDN of the last day it was handled
var NOTIFY_KEY = 'event_reminders_notify';
var NOTIFIED_KEY = 'event_reminders_notified';
var NOTIFY_HOUR = 8;
// Reminder choice for the .ics export (a key of LunarIcs.ALARMS)
var ALARM_KEY = 'event_reminders_ics_alarm';
// Preset order matches I18n list 'swatchNames'
var ACCENT_PRESETS = ['#ff8794', '#e8577e', '#ff9a5a', '#e6b340', '#4cb38a', '#2ab3b1', '#4d8df5', '#9b6ad8', '#6b7a8f'];
var EXPORT_YEARS = 10;
var VIEWS = ['calendar', 'list', 'events', 'settings'];
var RANGES = ['this-week', 'next-week', 'this-month', 'next-month'];
var CATEGORY_KEYS = { personal: 'catPersonal', festival: 'catFestival', holiday: 'catHoliday', term: 'catTerm', monthly: 'catMonthly' };
var DOT_CATEGORIES = ['personal', 'festival', 'holiday', 'term'];

// UI text in the current language (i18n.js)
var t = I18n.t;

function categoryLabel(category) {
    return t(CATEGORY_KEYS[category]);
}

function weekdayName(index) {
    return I18n.list('weekdaysFull')[index];
}

var state = {
    data: null,
    view: 'calendar',
    range: 'this-week',
    cal: { year: 0, month: 0, selectedJd: 0 },
    editingId: null,
    editor: { repeat: 'yearly', calendar: 'lunar', anchorJd: null, moreOpen: false }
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
        localStorage.setItem(DIRTY_KEY, '1');
    } catch (e) {
        showToast(t('saveFailed', { error: e instanceof Error ? e.message : String(e) }), 'error');
    }
    syncWidget();
}

// Copies the events into a cache the service worker can read (it has no localStorage) and asks it to redraw the
// Widgets board card. The copy stays on this device, like localStorage.
var WIDGET_CACHE = 'event-reminders-widget';
var WIDGET_DATA_KEY = 'widget-events.json';

function syncWidget() {
    if (!('caches' in window) || !('serviceWorker' in navigator) || location.protocol === 'file:') return;
    // Notes are left out: the card only shows titles and dates
    var events = state.data.events.map(function(event) {
        var copy = {};
        Object.keys(event).forEach(function(key) { if (key !== 'notes') copy[key] = event[key]; });
        return copy;
    });
    var body = JSON.stringify({ settings: { dateFormat: state.data.settings.dateFormat }, events: events });
    caches.open(WIDGET_CACHE)
        .then(function(cache) {
            return cache.put(WIDGET_DATA_KEY, new Response(body, { headers: { 'Content-Type': 'application/json' } }));
        })
        .then(function() { return navigator.serviceWorker.ready; })
        .then(function(reg) { if (reg.active) reg.active.postMessage('refresh-widget'); })
        .catch(function() {});
}

// Called by sync.js after a successful Drive backup
function onBackupSaved() {
    localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
    localStorage.removeItem(DIRTY_KEY);
    renderBackupState();
}

// The reminder shows when you have events and never backed up, or changed something since
function renderBackupState() {
    var last = localStorage.getItem(LAST_BACKUP_KEY);
    var lastDate = last ? new Date(last) : null;
    if (lastDate && !isNaN(lastDate.getTime())) {
        var jd = LunarCal.jdFromDate(lastDate.getDate(), lastDate.getMonth() + 1, lastDate.getFullYear());
        var time = pad2(lastDate.getHours()) + ':' + pad2(lastDate.getMinutes());
        $('backup-status').textContent = t('backupLast', { date: formatDate(jd, true) + ' ' + time });
    } else {
        lastDate = null;
        $('backup-status').textContent = t('backupNever');
    }
    var needsBackup = !lastDate || localStorage.getItem(DIRTY_KEY) === '1';
    $('backup-banner').hidden = !(state.data.events.length > 0 && needsBackup);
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
    if (!/^#[0-9a-f]{6}$/.test(hex)) return;
    applyAccentColor(hex);
    if (hex === DEFAULT_ACCENT) localStorage.removeItem(ACCENT_KEY);
    else localStorage.setItem(ACCENT_KEY, hex);
    renderAccent();
}

function buildSwatches() {
    var list = $('accent-swatches');
    ACCENT_PRESETS.forEach(function(hex) {
        var b = el('button', 'swatch');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('data-accent', hex);
        b.style.background = hex;
        list.appendChild(b);
    });
}

function renderAccent() {
    var accent = currentAccent();
    var isPreset = false;
    var swatches = $('accent-swatches').children;
    var names = I18n.list('swatchNames');
    for (var i = 0; i < swatches.length; i++) {
        swatches[i].title = names[i];
        swatches[i].setAttribute('aria-label', names[i]);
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

function pad2(n) {
    return (n < 10 ? '0' : '') + n;
}

// A solar date as numbers in the chosen format (dd/mm/yyyy by default); the year is optional
function fmtSolar(day, month, year) {
    var format = state.data.settings.dateFormat;
    if (format === 'ymd') return (year !== undefined ? year + '-' : '') + pad2(month) + '-' + pad2(day);
    var dayMonth = format === 'mdy' ? pad2(month) + '/' + pad2(day) : pad2(day) + '/' + pad2(month);
    return year !== undefined ? dayMonth + '/' + year : dayMonth;
}

function numDate(jd, withYear) {
    var d = LunarCal.jdToDate(jd);
    return fmtSolar(d.day, d.month, withYear ? d.year : undefined);
}

// "T3, 15/12/2026" (vi) or "Tue, 15/12/2026" (en)
function formatDate(jd, withYear) {
    return I18n.list('weekdaysShort')[weekdayIndex(jd)] + ', ' + numDate(jd, withYear);
}

function formatRange(bounds) {
    var sameYear = LunarCal.jdToDate(bounds.from).year === LunarCal.jdToDate(bounds.to).year;
    return numDate(bounds.from, !sameYear) + ' - ' + numDate(bounds.to, true);
}

function relativeDay(jd, today) {
    var diff = jd - today;
    if (diff === 0) return t('relToday');
    if (diff === 1) return t('relTomorrow');
    if (diff === -1) return t('relYesterday');
    return diff > 0 ? t('relIn', { n: diff }) : t('relAgo', { n: -diff });
}

// Lunar dates are always written day/month, whatever the solar date format
function lunarDM(day, month, leap) {
    return day + '/' + month + (leap ? t('leapSuffix') : '');
}

function shortLunar(lunar) {
    return t('lunarShort', { d: lunar.day, m: lunar.month }) + (lunar.leap ? t('leapSuffix') : '');
}

// 'YYYY-MM-DD' -> the chosen date format, e.g. 08/12/2026
function isoLabel(iso) {
    return numDate(LunarEvents.isoToJd(iso), true);
}

function ruleText(event) {
    var limits = (event.startDate ? t('ruleFrom', { date: isoLabel(event.startDate) }) : '') +
        (event.endDate ? t('ruleUntil', { date: isoLabel(event.endDate) }) : '');
    return baseRuleText(event) + limits;
}

function baseRuleText(event) {
    var lunar = event.calendar === 'lunar';
    if (event.repeat === 'weekly') return t('ruleWeekly', { weekday: weekdayName(event.weekday) });
    if (event.repeat === 'monthly') return t(lunar ? 'ruleMonthlyLunar' : 'ruleMonthlySolar', { d: event.day });
    if (event.repeat === 'once') {
        return lunar
            ? t('ruleOnceLunar', { date: lunarDM(event.day, event.month, event.leap) + '/' + event.year })
            : t('ruleOnceSolar', { date: fmtSolar(event.day, event.month, event.year) });
    }
    if (!lunar) return t('ruleYearlySolar', { date: fmtSolar(event.day, event.month) });
    return t('ruleYearlyLunar', { date: lunarDM(event.day, event.month, false) }) + (event.alsoInLeapMonth ? t('ruleAlsoLeap') : '');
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
    var toast = $('toast');
    toast.textContent = msg;
    toast.className = 'toast show' + (type ? ' ' + type : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function() {
        toast.className = 'toast';
    }, 3500);
}

// Open dialogs, innermost last, with the element that had focus before each opened
var modalStack = [];

function openModal(modal, focusTarget) {
    modalStack.push({ modal: modal, opener: document.activeElement });
    modal.hidden = false;
    focusTarget.focus();
}

// Hides the dialog and returns focus to whatever opened it, if that is still on screen
function closeModal(modal) {
    modal.hidden = true;
    for (var i = modalStack.length - 1; i >= 0; i--) {
        if (modalStack[i].modal !== modal) continue;
        var opener = modalStack.splice(i, 1)[0].opener;
        if (opener && document.contains(opener) && opener.getClientRects().length) opener.focus();
        return;
    }
}

// Keeps Tab and Shift+Tab inside the innermost open dialog
function trapFocus(e) {
    if (e.key !== 'Tab' || modalStack.length === 0) return;
    var card = modalStack[modalStack.length - 1].modal.querySelector('.modal-card');
    var focusables = Array.prototype.filter.call(
        card.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])'),
        function(node) { return !node.disabled && node.getClientRects().length > 0; }
    );
    if (focusables.length === 0) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || !card.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !card.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
    }
}

function showConfirmDialog(title, message, onConfirm, okLabel, danger) {
    var modal = $('confirm-modal');
    $('confirm-title').textContent = title;
    $('confirm-message').textContent = message;
    var ok = $('confirm-ok-btn');
    ok.textContent = okLabel || t('ok');
    ok.className = 'btn ' + (danger ? 'btn-danger' : 'btn-primary');
    ok.onclick = function() {
        closeModal(modal);
        if (onConfirm) onConfirm();
    };
    $('confirm-cancel-btn').onclick = function() {
        closeModal(modal);
    };
    openModal(modal, ok);
}

// ══════════════════════════════════════════════════════════════
//  Rendering: today card
// ══════════════════════════════════════════════════════════════

function renderToday() {
    var today = todayJd();
    var date = LunarCal.jdToDate(today);
    var lunar = LunarCal.jdToLunar(today);
    $('today-date').textContent = weekdayName(weekdayIndex(today)) + ', ' + fmtSolar(date.day, date.month, date.year);
    $('today-lunar').textContent = shortLunar(lunar) + ', ' + LunarCal.canChiYear(lunar.year);
}

// Text that depends on the language but not on data: static [data-i18n] elements, month strip, weekday header
function applyLanguage() {
    I18n.setLanguage(state.data.settings.language);
    I18n.applyToDom(document);
    var strip = $('month-strip').children;
    var names = I18n.list('monthsStrip');
    for (var i = 0; i < strip.length; i++) strip[i].textContent = names[i];
    var row = $('weekday-row');
    row.replaceChildren();
    I18n.list('weekdaysShort').forEach(function(name) { row.appendChild(el('span', null, name)); });
}

// ══════════════════════════════════════════════════════════════
//  Rendering: calendar view
// ══════════════════════════════════════════════════════════════

function buildMonthStrip() {
    var strip = $('month-strip');
    for (var m = 1; m <= 12; m++) {
        var b = el('button');
        b.type = 'button';
        b.setAttribute('data-month', String(m));
        strip.appendChild(b);
    }
}

function selectDay(jd) {
    var d = LunarCal.jdToDate(jd);
    state.cal = { year: d.year, month: d.month, selectedJd: jd };
    renderCalendar();
}

// Moves the calendar to another month; keeps today selected if it is in that month, else the 1st
function showMonth(year, month) {
    var today = todayJd();
    var now = LunarCal.jdToDate(today);
    selectDay(now.year === year && now.month === month ? today : LunarCal.jdFromDate(1, month, year));
}

// Previous (-1) or next (+1) month, crossing year boundaries
function stepMonth(delta) {
    var index = state.cal.year * 12 + (state.cal.month - 1) + delta;
    showMonth(Math.floor(index / 12), (index % 12) + 1);
}

function renderCalendar() {
    var cal = state.cal;
    var today = todayJd();
    $('cal-year').textContent = String(cal.year);
    $('month-label').textContent = t('monthYear', { month: I18n.list('monthsTitle')[cal.month - 1], year: cal.year });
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
    $('later-label').textContent = events.length ? t('laterIn', { month: I18n.list('monthsLong')[state.cal.month - 1] }) : '';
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
    var lunar = LunarCal.jdToLunar(jd);
    var today = todayJd();
    var weekday = weekdayName(weekdayIndex(jd));
    $('sel-weekday').textContent = jd === today ? t('todayWeekday', { weekday: weekday }) : weekday;
    $('sel-date').textContent = numDate(jd, true);
    $('sel-lunar').textContent = shortLunar(lunar) + ', ' + LunarCal.canChiYear(lunar.year) +
        (jd !== today ? '  ·  ' + relativeDay(jd, today) : '');

    var list = $('sel-events');
    list.replaceChildren();
    if (events.length === 0) {
        list.appendChild(el('li', 'none', t('noEvents')));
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
        li.appendChild(el('span', 'kind', categoryLabel(o.category)));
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
    $('range-label').textContent = t('upcomingRange', { range: formatRange(bounds) });

    var list = $('upcoming-list');
    list.replaceChildren();
    var occurrences = LunarEvents.occurrences(state.data, bounds.from, bounds.to);
    if (occurrences.length === 0) {
        list.appendChild(el('p', 'empty', t('nothingInRange')));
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
        // Mark the next event that is not a plain lunar 1st/15th as "next up"
        var isNext = !highlighted && !past && o.category !== 'monthly';
        if (isNext) {
            item.classList.add('highlight');
            highlighted = true;
        }
        item.appendChild(el('i', 'dot cat-' + o.category));
        var body = el('span', 'tl-body');
        var title = el('span', 'tl-title', o.title);
        if (isNext) title.appendChild(el('span', 'tl-badge', t('nextBadge')));
        body.appendChild(title);
        body.appendChild(el('span', 'tl-sub', o.notes || categoryLabel(o.category)));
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
        list.appendChild(el('p', 'empty', t('noEventsYet')));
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
        var lunar = row.event.calendar === 'lunar';
        var badge = el('span', 'cal-badge' + (lunar ? ' lunar' : ''), t(lunar ? 'badgeLunar' : 'badgeSolar'));
        badge.title = t(lunar ? 'badgeLunarTitle' : 'badgeSolarTitle');
        item.appendChild(badge);
        var body = el('span');
        body.appendChild(el('span', 'event-title', row.event.title));
        body.appendChild(el('span', 'event-rule', ruleText(row.event)));
        var nextText;
        if (row.nextJd !== null) {
            nextText = t('next', { date: formatDate(row.nextJd, true), rel: relativeDay(row.nextJd, today) });
        } else if (row.event.repeat === 'once') {
            nextText = t('passed', { date: formatDate(LunarEvents.onceJd(row.event), true) });
        } else if (row.event.endDate && LunarEvents.isoToJd(row.event.endDate) < today) {
            nextText = t('endedOn', { date: isoLabel(row.event.endDate) });
        } else {
            nextText = t('noDateNextYear');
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
    $('date-format-select').value = state.data.settings.dateFormat;
    $('theme-select').value = currentTheme();
    renderAccent();
    $('feed-vi').textContent = new URL('holidays.ics', location.href).href;
    $('feed-en').textContent = new URL('holidays-en.ics', location.href).href;
    $('export-alarm').value = currentAlarm();
    renderNotify();
}

// Re-renders everything that depends on events or settings
function renderAll() {
    applyLanguage();
    renderToday();
    renderCalendar();
    renderList();
    renderEvents();
    renderSettings();
    renderBackupState();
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
    $('fab').hidden = name === 'settings';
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

    fillSelect($('ev-weekday'), I18n.list('weekdaysFull').map(function(name, i) { return { value: i, label: name }; }), v.weekday);

    var thisYear = LunarCal.jdToDate(todayJd()).year;
    var years = [];
    var firstYear = Math.min(thisYear - 5, v.year || thisYear);
    var lastYear = Math.max(thisYear + 30, v.year || thisYear);
    for (var y = firstYear; y <= lastYear; y++) years.push({ value: y, label: String(y) });
    fillSelect($('ev-year'), years, v.year || thisYear);
    var year = Number($('ev-year').value);

    var months = [];
    for (var m = 1; m <= 12; m++) {
        months.push({
            value: m,
            label: lunar
                ? t('monthOptionLunar', { m: m }) + (m === 1 ? ' (Giêng)' : m === 12 ? ' (Chạp)' : '')
                : I18n.list('monthsSolar')[m - 1]
        });
    }
    fillSelect($('ev-month'), months, v.month);
    var month = Number($('ev-month').value);

    // Leap option: yearly lunar repeats in the leap month too; a one-time lunar date can be in the leap month
    var leapRow = $('ev-leap-row');
    if (lunar && repeat === 'yearly') {
        leapRow.hidden = false;
        $('ev-leap-label').textContent = t('leapYearly');
        $('ev-leap').checked = v.leap;
    } else if (lunar && repeat === 'once' && LunarCal.leapMonthOf(year) === month) {
        leapRow.hidden = false;
        $('ev-leap-label').textContent = t('leapOnce', { year: year, m: month });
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
    renderMoreOptions();
    updateEditorPreview();
}

// "More options" holds the leap-month choice and start/end dates. One-time events have no toggle:
// their leap choice only appears when that year repeats the month, and then it shows directly.
function renderMoreOptions() {
    var toggle = $('ev-more-toggle');
    if (selectedRepeat() === 'once') {
        toggle.hidden = true;
        $('ev-more').hidden = $('ev-leap-row').hidden;
        return;
    }
    toggle.hidden = false;
    toggle.setAttribute('aria-expanded', state.editor.moreOpen ? 'true' : 'false');
    toggle.textContent = t(state.editor.moreOpen ? 'fewerOptions' : 'moreOptions');
    $('ev-more').hidden = !state.editor.moreOpen;
}

// Start/end dates: day, month and year dropdowns in the chosen date order; all empty = no limit
function buildDateSelects(id) {
    ['d', 'm', 'y'].forEach(function(part) {
        var select = el('select');
        select.setAttribute('data-part', part);
        $(id).appendChild(select);
    });
}

function fillDateSelects(id, iso) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    var value = match ? { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) } : { y: '', m: '', d: '' };
    var thisYear = LunarCal.jdToDate(todayJd()).year;
    var options = { d: [{ value: '', label: t('fDay') }], m: [{ value: '', label: t('fMonth') }], y: [{ value: '', label: t('fYear') }] };
    for (var d = 1; d <= 31; d++) options.d.push({ value: d, label: pad2(d) });
    for (var m = 1; m <= 12; m++) options.m.push({ value: m, label: pad2(m) });
    var firstYear = Math.min(thisYear - 10, value.y || thisYear);
    var lastYear = Math.max(thisYear + 30, value.y || thisYear);
    for (var y = firstYear; y <= lastYear; y++) options.y.push({ value: y, label: String(y) });
    var order = { dmy: 'dmy', mdy: 'mdy', ymd: 'ymd' }[state.data.settings.dateFormat] || 'dmy';
    var selects = $(id).querySelectorAll('select');
    for (var i = 0; i < selects.length; i++) {
        var part = selects[i].getAttribute('data-part');
        fillSelect(selects[i], options[part], value[part]);
        selects[i].style.order = String(order.indexOf(part));
        selects[i].setAttribute('aria-label', t(part === 'd' ? 'fDay' : part === 'm' ? 'fMonth' : 'fYear'));
    }
}

// '' when all three are empty, 'YYYY-MM-DD' for a real date, null when partly filled or not a real date
function readDateSelects(id) {
    var parts = {};
    var selects = $(id).querySelectorAll('select');
    for (var i = 0; i < selects.length; i++) parts[selects[i].getAttribute('data-part')] = selects[i].value;
    if (!parts.d && !parts.m && !parts.y) return '';
    if (!parts.d || !parts.m || !parts.y) return null;
    var iso = parts.y + '-' + pad2(Number(parts.m)) + '-' + pad2(Number(parts.d));
    return LunarEvents.isoToJd(iso) === null ? null : iso;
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
        // Partly filled dates count as empty here; saveEditor reports them
        fields.startDate = readDateSelects('ev-start') || '';
        fields.endDate = readDateSelects('ev-end') || '';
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
        text = t('next', { date: formatDate(next.jd, true), rel: relativeDay(next.jd, today) }) +
            (event.calendar === 'lunar' ? '' : ', ' + shortLunar(next.lunar));
    } else if (event && event.repeat === 'once') {
        var past = LunarEvents.onceJd(event);
        if (past !== null) text = t('datePassed', { date: formatDate(past, true), rel: relativeDay(past, today) });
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
    if (repeat === 'monthly') return t(calendar === 'lunar' ? 'descMonthlyLunar' : 'descMonthlySolar', { d: v.day });
    if (calendar === 'lunar') return t('descLunar', { date: lunarDM(v.day, v.month, false) + (repeat === 'once' ? '/' + v.year : '') });
    return fmtSolar(v.day, v.month, repeat === 'once' ? v.year : undefined);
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
        $('ev-convert-hint').textContent = t('convertedFrom', { what: describeDate(before, from.repeat, from.calendar) }) +
            (from.repeat === 'once' ? '' : ' (' + formatDate(jd, true) + ')') +
            (LunarCal.jdToLunar(jd).leap && to.calendar === 'lunar' ? t('convertedLeap') : '');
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
    $('event-modal-title').textContent = t(event ? 'editEvent' : 'addEvent');
    $('ev-title').value = event ? event.title : '';
    $('ev-notes').value = event ? event.notes : '';
    fillDateSelects('ev-start', event && event.startDate);
    fillDateSelects('ev-end', event && event.endDate);
    state.editor.moreOpen = Boolean(event && (event.startDate || event.endDate || event.alsoInLeapMonth));
    setRadio('ev-repeat', repeat);
    setRadio('ev-calendar', calendar);
    $('ev-delete').hidden = !event;
    $('ev-error').textContent = '';
    refreshEditorOptions(values);
    openModal($('event-modal'), $('ev-title'));
}

function closeEditor() {
    closeModal($('event-modal'));
    state.editingId = null;
}

function saveEditor(e) {
    e.preventDefault();
    if (!$('ev-title').value.trim()) {
        $('ev-error').textContent = t('errTitle');
        $('ev-title').focus();
        return;
    }
    var fields = editorFields(state.editingId || LunarEvents.newEventId());
    if (fields.repeat !== 'once') {
        var badDate = readDateSelects('ev-start') === null ? 'errStartInvalid' : readDateSelects('ev-end') === null ? 'errEndInvalid' : null;
        if (badDate) {
            state.editor.moreOpen = true;
            renderMoreOptions();
            $('ev-error').textContent = t(badDate);
            return;
        }
    }
    if (fields.startDate && fields.endDate && fields.endDate < fields.startDate) {
        $('ev-error').textContent = t('errEndBeforeStart');
        return;
    }
    var event = LunarEvents.sanitizeEvent(fields);
    if (!event) {
        $('ev-error').textContent = t('errCheck');
        return;
    }
    var index = findEventIndex(event.id);
    if (index === -1) state.data.events.push(event);
    else state.data.events[index] = event;
    saveData();
    closeEditor();
    renderAll();
    showToast(t('toastSaved', { title: event.title }), 'success');
}

function deleteEditing() {
    var index = findEventIndex(state.editingId);
    if (index === -1) return;
    var event = state.data.events[index];
    showConfirmDialog(t('deleteTitle'), t('deleteConfirm', { title: event.title }), function() {
        state.data.events.splice(findEventIndex(event.id), 1);
        saveData();
        closeEditor();
        renderAll();
        showToast(t('toastDeleted', { title: event.title }));
    }, t('delete'), true);
}

// ══════════════════════════════════════════════════════════════
//  Import (.ics)
// ══════════════════════════════════════════════════════════════

var IMPORT_MAX_BYTES = 2 * 1024 * 1024;
var importState = null; // result of LunarIcsImport.readIcs while the preview is open

function startImport(file) {
    if (!file) return;
    if (file.size > IMPORT_MAX_BYTES) {
        showToast(t('importTooBig'), 'error');
        return;
    }
    file.text().then(function(text) {
        var result = LunarIcsImport.readIcs(text, state.data.events);
        if (result.candidates.length === 0) {
            showToast(t('importNone'), 'error');
            return;
        }
        importState = result;
        renderImport();
        openModal($('import-modal'), $('import-confirm'));
    }).catch(function(e) {
        showToast(t('importReadFailed') + ' ' + (e instanceof Error ? e.message : String(e)), 'error');
    });
}

// The event a candidate would become, through the same validation as the editor
function importPreviewEvent(candidate) {
    var fields = LunarIcsImport.currentFields(candidate);
    var raw = { id: 'import-preview', title: candidate.title, notes: candidate.notes };
    Object.keys(fields).forEach(function(k) { raw[k] = fields[k]; });
    return LunarEvents.sanitizeEvent(raw);
}

function renderImport() {
    var result = importState;
    var skipped = result.skipped;
    var parts = [];
    if (skipped.builtIn) parts.push(t('skippedBuiltIn', { n: skipped.builtIn }));
    if (skipped.cancelled) parts.push(t('skippedCancelled', { n: skipped.cancelled }));
    if (skipped.changedInstance) parts.push(t('skippedChanged', { n: skipped.changedInstance }));
    if (skipped.invalid) parts.push(t('skippedInvalid', { n: skipped.invalid }));
    if (skipped.overLimit) parts.push(t('skippedOverLimit', { n: skipped.overLimit }));
    $('import-summary').textContent = t('importSummary', { n: result.total }) + (parts.length ? ' ' + t('importSkipped', { list: parts.join(', ') }) : '');

    var list = $('import-list');
    list.replaceChildren();
    result.candidates.forEach(function(c) {
        var li = el('li', 'import-item' + (c.include ? '' : ' off'));
        var include = el('input');
        include.type = 'checkbox';
        include.id = 'imp-inc-' + c.key;
        include.checked = c.include;
        include.setAttribute('data-include', c.key);
        include.setAttribute('aria-label', c.title);
        li.appendChild(include);

        var body = el('label', 'import-body');
        body.htmlFor = include.id;
        body.appendChild(el('span', 'import-title', c.title));
        var preview = importPreviewEvent(c);
        if (preview) body.appendChild(el('span', 'import-rule', ruleText(preview)));
        body.appendChild(el('span', 'import-anchor', t('importAnchor', { date: formatDate(c.anchorJd, true) })));
        var flags = [];
        if (c.duplicate) flags.push(t('importFlagDuplicate'));
        if (c.unsupported) flags.push(t('importFlagUnsupported'));
        if (c.suggestedLunar && c.useLunar) flags.push(t('importFlagSuggested'));
        if (!c.allDay) flags.push(t('importFlagTimed'));
        if (flags.length) body.appendChild(el('span', 'import-flags', flags.join(' · ')));
        li.appendChild(body);

        if (c.lunar) {
            var sw = el('label', 'lunar-switch');
            var lunar = el('input');
            lunar.type = 'checkbox';
            lunar.id = 'imp-lunar-' + c.key;
            lunar.checked = c.useLunar;
            lunar.setAttribute('data-lunar', c.key);
            sw.appendChild(lunar);
            sw.appendChild(el('span', null, t('importLunarSwitch')));
            li.appendChild(sw);
        }
        list.appendChild(li);
    });

    var selected = result.candidates.filter(function(c) { return c.include; }).length;
    $('import-all').checked = selected === result.candidates.length;
    $('import-all').indeterminate = selected > 0 && selected < result.candidates.length;
    $('import-confirm').textContent = t('importConfirm', { n: selected });
    $('import-confirm').disabled = selected === 0;
}

function findCandidate(key) {
    for (var i = 0; i < importState.candidates.length; i++) {
        if (importState.candidates[i].key === key) return importState.candidates[i];
    }
    return null;
}

// Re-renders the preview and puts focus back on the control that changed
function rerenderImport(focusId) {
    renderImport();
    var target = $(focusId);
    if (target) target.focus();
}

function confirmImport() {
    var added = 0;
    importState.candidates.forEach(function(c) {
        if (!c.include) return;
        var raw = { id: LunarEvents.newEventId(), title: c.title, notes: c.notes };
        var fields = LunarIcsImport.currentFields(c);
        Object.keys(fields).forEach(function(k) { raw[k] = fields[k]; });
        var event = LunarEvents.sanitizeEvent(raw);
        if (!event) return;
        state.data.events.push(event);
        added++;
    });
    closeImport();
    if (added) {
        saveData();
        renderAll();
    }
    showToast(t('importDone', { n: added }), 'success');
}

function closeImport() {
    closeModal($('import-modal'));
    importState = null;
}

// ══════════════════════════════════════════════════════════════
//  Export and copy
// ══════════════════════════════════════════════════════════════

function exportIcs() {
    var includeBuiltIns = $('export-builtins').checked;
    if (!includeBuiltIns && state.data.events.length === 0) {
        showToast(t('exportNone'), 'error');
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
    var ics = LunarIcs.buildCalendar(entries, {
        name: 'Event Reminders', language: settings.language, now: new Date(), alarms: LunarIcs.ALARMS[currentAlarm()]
    });
    var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = el('a');
    a.href = url;
    a.download = 'event-reminders.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
    showToast(t('exportDone', {
        n: entries.length,
        series: series ? t('exportSeries', { n: series }) : '',
        from: year,
        to: year + EXPORT_YEARS
    }), 'success');
}

function copyText(id) {
    var text = $(id).textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function() {
            showToast(t('copied'), 'success');
        }).catch(function() {
            showToast(t('copyFailed'), 'error');
        });
    } else {
        showToast(t('copyUnavailable'), 'error');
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
    $('month-prev').addEventListener('click', function() { stepMonth(-1); });
    $('month-next').addEventListener('click', function() { stepMonth(1); });
    // Horizontal swipe on the month grid: left = next month, right = previous month
    var touchStart = null;
    $('cal-grid').addEventListener('touchstart', function(e) {
        touchStart = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    }, { passive: true });
    $('cal-grid').addEventListener('touchend', function(e) {
        if (!touchStart || e.changedTouches.length !== 1) return;
        var dx = e.changedTouches[0].clientX - touchStart.x;
        var dy = e.changedTouches[0].clientY - touchStart.y;
        touchStart = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) stepMonth(dx < 0 ? 1 : -1);
    });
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
        // In the Calendar view both add buttons use the selected day; elsewhere the floating one uses today
        adds[a].addEventListener('click', function() {
            openEditor(null, state.view === 'calendar' ? state.cal.selectedJd : todayJd());
        });
    }
    $('ev-more-toggle').addEventListener('click', function() {
        state.editor.moreOpen = !state.editor.moreOpen;
        renderMoreOptions();
    });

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
    document.addEventListener('keydown', trapFocus);
    document.addEventListener('keydown', function(e) {
        if (e.key !== 'Escape') return;
        if (!$('confirm-modal').hidden) closeModal($('confirm-modal'));
        else if (!$('event-modal').hidden) closeEditor();
        else if (!$('import-modal').hidden) closeImport();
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
    $('date-format-select').addEventListener('change', function(e) {
        var value = e.target.value;
        state.data.settings.dateFormat = value === 'mdy' || value === 'ymd' ? value : 'dmy';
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
    $('notify-toggle').addEventListener('change', function(e) { setNotify(e.target.checked); });
    document.addEventListener('visibilitychange', checkNotify);
    setInterval(checkNotify, 60000);
    $('export-alarm').addEventListener('change', function(e) {
        localStorage.setItem(ALARM_KEY, LunarIcs.ALARMS[e.target.value] ? e.target.value : 'none');
    });
    $('backup-btn').addEventListener('click', syncExport);
    $('backup-now').addEventListener('click', syncExport);

    // Import: pick a file, then the preview dialog
    $('import-btn').addEventListener('click', function() { $('import-file').click(); });
    $('import-file').addEventListener('change', function(e) {
        startImport(e.target.files[0]);
        e.target.value = ''; // so choosing the same file again fires "change"
    });
    $('import-list').addEventListener('change', function(e) {
        var key = e.target.getAttribute('data-include') || e.target.getAttribute('data-lunar');
        var candidate = key ? findCandidate(key) : null;
        if (!candidate) return;
        if (e.target.hasAttribute('data-include')) candidate.include = e.target.checked;
        else LunarIcsImport.setLunar(candidate, e.target.checked, state.data.events);
        rerenderImport(e.target.id);
    });
    $('import-all').addEventListener('change', function(e) {
        importState.candidates.forEach(function(c) { c.include = e.target.checked; });
        rerenderImport('import-all');
    });
    $('import-cancel').addEventListener('click', closeImport);
    $('import-confirm').addEventListener('click', confirmImport);
    $('import-modal').addEventListener('click', function(e) {
        if (e.target === $('import-modal')) closeImport();
    });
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
    buildDateSelects('ev-start');
    buildDateSelects('ev-end');
    var today = LunarCal.jdToDate(todayJd());
    state.cal = { year: today.year, month: today.month, selectedJd: todayJd() };
    wireEvents();
    renderAll();
    showView(state.view);
    registerServiceWorker();
    syncWidget();
    checkNotify();
}

// ══════════════════════════════════════════════════════════════
//  Daily notification and export reminders
// ══════════════════════════════════════════════════════════════

function currentAlarm() {
    var value = localStorage.getItem(ALARM_KEY);
    return value && LunarIcs.ALARMS[value] ? value : 'none';
}

function notifySupported() {
    return 'Notification' in window;
}

function notifyOn() {
    return notifySupported() && localStorage.getItem(NOTIFY_KEY) === '1' && Notification.permission === 'granted';
}

function renderNotify() {
    var box = $('notify-toggle');
    var status = $('notify-status');
    var supported = notifySupported();
    box.disabled = !supported;
    box.checked = notifyOn();
    var message = !supported ? t('notifyUnsupported')
        : Notification.permission === 'denied' ? t('notifyBlocked') : '';
    status.textContent = message;
    status.hidden = !message;
}

// Turning it on asks for permission; the first check runs right away (it shows only after NOTIFY_HOUR)
function setNotify(on) {
    if (!on || !notifySupported()) {
        localStorage.removeItem(NOTIFY_KEY);
        renderNotify();
        return;
    }
    Notification.requestPermission().then(function(permission) {
        if (permission === 'granted') {
            localStorage.setItem(NOTIFY_KEY, '1');
            localStorage.removeItem(NOTIFIED_KEY);
            showToast(t('notifyOn'));
            checkNotify();
        } else {
            localStorage.removeItem(NOTIFY_KEY);
        }
        renderNotify();
    });
}

// Once a day from NOTIFY_HOUR while the app is open: today's and tomorrow's events, if any
function checkNotify() {
    if (!notifyOn() || new Date().getHours() < NOTIFY_HOUR) return;
    var today = todayJd();
    if (localStorage.getItem(NOTIFIED_KEY) === String(today)) return;
    localStorage.setItem(NOTIFIED_KEY, String(today));
    var due = LunarEvents.dueSoon(state.data, today);
    var lines = [];
    if (due.today.length) lines.push(t('notifyToday', { list: due.today.join(', ') }));
    if (due.tomorrow.length) lines.push(t('notifyTomorrow', { list: due.tomorrow.join(', ') }));
    if (lines.length) showNotification('Event Reminders', lines.join('\n'));
}

// Through the service worker when there is one (its notificationclick opens the app), else directly
function showNotification(title, body) {
    var options = { body: body, tag: 'event-reminders-daily', icon: 'icons/icon-192.png' };
    var direct = function() {
        try { new Notification(title, options); } catch (e) { /* not allowed outside a service worker */ }
    };
    if (!('serviceWorker' in navigator)) {
        direct();
        return;
    }
    navigator.serviceWorker.getRegistration().then(function(reg) {
        if (reg && reg.active) return reg.showNotification(title, options);
        direct();
    }).catch(direct);
}

// The service worker feeds the Windows Widgets board card and opens the app from a notification; failures (WebView, file://) are harmless.
function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        navigator.serviceWorker.register('sw.js').catch(function() {});
    }
}

init();

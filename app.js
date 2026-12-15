// Event Reminders -- state, storage, rendering and UI wiring.
// Depends on lunar.js (LunarCal), events.js (LunarEvents), ics.js (LunarIcs), sync.js.

var STORAGE_KEY = 'event_reminders_data';
var RANGE_KEY = 'event_reminders_range';
var EXPORT_YEARS = 10;
var RANGES = ['this-week', 'next-week', 'this-month', 'next-month'];
var MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var CATEGORY_LABELS = { personal: 'My event', festival: 'Festival', holiday: 'Holiday', term: 'Solar term', monthly: 'Lunar day' };

var state = {
    data: null,
    range: 'this-week',
    editingId: null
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
//  Dates
// ══════════════════════════════════════════════════════════════

function todayJd() {
    var now = new Date();
    return LunarCal.jdFromDate(now.getDate(), now.getMonth() + 1, now.getFullYear());
}

function jdOf(date) {
    return LunarCal.jdFromDate(date.day, date.month, date.year);
}

function monthEndJd(year, month) {
    var next = month === 12 ? { year: year + 1, month: 1 } : { year: year, month: month + 1 };
    return LunarCal.jdFromDate(1, next.month, next.year) - 1;
}

// Returns { from, to } as Julian day numbers. Weeks start on Monday (JDN % 7 === 0 is a Monday).
function rangeBounds(range, today) {
    var weekStart = today - (today % 7);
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

function formatDate(date, withYear) {
    var weekday = new Date(date.year, date.month - 1, date.day).toLocaleDateString('en-US', { weekday: 'short' });
    return weekday + ', ' + MONTH_NAMES[date.month - 1] + ' ' + date.day + (withYear ? ', ' + date.year : '');
}

function formatRange(bounds) {
    var a = LunarCal.jdToDate(bounds.from);
    var b = LunarCal.jdToDate(bounds.to);
    var left = MONTH_NAMES[a.month - 1] + ' ' + a.day + (a.year !== b.year ? ', ' + a.year : '');
    return left + ' - ' + MONTH_NAMES[b.month - 1] + ' ' + b.day + ', ' + b.year;
}

function relativeDay(jd, today) {
    var diff = jd - today;
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    return diff > 0 ? 'in ' + diff + ' days' : diff * -1 + ' days ago';
}

function shortLunar(lunar) {
    return 'Lunar ' + lunar.day + '/' + lunar.month + (lunar.leap ? ' (leap)' : '');
}

function ruleText(event) {
    if (event.calendar === 'solar') return 'Every year on ' + MONTH_NAMES[event.month - 1] + ' ' + event.day;
    return 'Lunar ' + event.day + '/' + event.month + ' every year' + (event.alsoInLeapMonth ? ', also in the leap month' : '');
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
//  Rendering
// ══════════════════════════════════════════════════════════════

function renderToday() {
    var today = todayJd();
    var date = LunarCal.jdToDate(today);
    var lunar = LunarCal.jdToLunar(today);
    $('today-line').textContent = formatDate(date, true) + '  ·  ' + shortLunar(lunar) + ', ' + LunarCal.canChiYear(lunar.year);
}

function renderUpcoming() {
    var today = todayJd();
    var bounds = rangeBounds(state.range, today);
    var segs = document.querySelectorAll('.seg[data-range]');
    for (var i = 0; i < segs.length; i++) {
        var active = segs[i].getAttribute('data-range') === state.range;
        segs[i].classList.toggle('active', active);
        segs[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    $('range-label').textContent = formatRange(bounds);

    var list = $('upcoming-list');
    list.replaceChildren();
    var occurrences = LunarEvents.occurrences(state.data, bounds.from, bounds.to);
    if (occurrences.length === 0) {
        list.appendChild(el('p', 'empty', 'Nothing in this range.'));
        return;
    }

    var group = null;
    var groupJd = null;
    occurrences.forEach(function(o) {
        if (o.jd !== groupJd) {
            groupJd = o.jd;
            group = el('div', 'day' + (o.jd < today ? ' past' : '') + (o.jd === today ? ' today' : ''));
            var head = el('div', 'day-head');
            head.appendChild(el('span', 'day-date', formatDate(o.date, false)));
            head.appendChild(el('span', 'day-rel', relativeDay(o.jd, today)));
            head.appendChild(el('span', 'day-lunar', shortLunar(o.lunar)));
            group.appendChild(head);
            list.appendChild(group);
        }
        var item = el(o.eventId ? 'button' : 'div', 'occ cat-' + o.category);
        if (o.eventId) {
            item.type = 'button';
            item.setAttribute('data-event-id', o.eventId);
        }
        item.appendChild(el('span', 'dot'));
        var body = el('span', 'occ-body');
        body.appendChild(el('span', 'occ-title', o.title));
        if (o.notes) body.appendChild(el('span', 'occ-notes', o.notes));
        item.appendChild(body);
        item.appendChild(el('span', 'occ-cat', CATEGORY_LABELS[o.category]));
        group.appendChild(item);
    });
}

function renderEvents() {
    var list = $('event-list');
    list.replaceChildren();
    if (state.data.events.length === 0) {
        list.appendChild(el('p', 'empty', 'No events yet. Add death anniversaries, birthdays and other dates you want to remember.'));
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
        var card = el('button', 'event-card');
        card.type = 'button';
        card.setAttribute('data-event-id', row.event.id);
        card.appendChild(el('span', 'event-title', row.event.title));
        card.appendChild(el('span', 'event-rule', ruleText(row.event)));
        var nextText = row.next
            ? 'Next: ' + formatDate(row.next.date, true) + ' (' + relativeDay(row.next.jd, today) + ')'
            : 'No date in the next year';
        card.appendChild(el('span', 'event-next', nextText));
        list.appendChild(card);
    });
}

function renderSettings() {
    var boxes = document.querySelectorAll('input[data-show]');
    for (var i = 0; i < boxes.length; i++) {
        boxes[i].checked = state.data.settings.show[boxes[i].getAttribute('data-show')];
    }
    $('language-select').value = state.data.settings.language;
    $('feed-vi').textContent = new URL('holidays.ics', location.href).href;
    $('feed-en').textContent = new URL('holidays-en.ics', location.href).href;
}

function renderAll() {
    renderToday();
    renderUpcoming();
    renderEvents();
    renderSettings();
}

function showView(name) {
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
        var active = tabs[i].getAttribute('data-view') === name;
        tabs[i].classList.toggle('active', active);
        tabs[i].setAttribute('aria-selected', active ? 'true' : 'false');
    }
    ['upcoming', 'events', 'settings'].forEach(function(v) {
        $('view-' + v).hidden = v !== name;
    });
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

function editorEvent() {
    return LunarEvents.sanitizeEvent({
        id: state.editingId || 'preview',
        title: $('ev-title').value || 'preview',
        calendar: selectedCalendar(),
        month: Number($('ev-month').value),
        day: Number($('ev-day').value),
        alsoInLeapMonth: $('ev-leap').checked,
        notes: $('ev-notes').value
    });
}

function updateEditorPreview() {
    var event = editorEvent();
    var next = event ? LunarEvents.nextOccurrence(event, todayJd()) : null;
    $('ev-preview').textContent = next
        ? 'Next: ' + formatDate(next.date, true) + ' (' + relativeDay(next.jd, todayJd()) + ')' +
          (event.calendar === 'solar' ? ', ' + shortLunar(next.lunar) : '')
        : '';
}

function openEditor(id) {
    var event = id ? state.data.events[findEventIndex(id)] : null;
    state.editingId = event ? event.id : null;
    $('event-modal-title').textContent = event ? 'Edit event' : 'Add event';
    $('ev-title').value = event ? event.title : '';
    $('ev-notes').value = event ? event.notes : '';
    $('ev-leap').checked = event ? event.alsoInLeapMonth : false;
    var calendar = event ? event.calendar : 'lunar';
    var radios = document.querySelectorAll('input[name="ev-calendar"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === calendar;
    $('ev-delete').hidden = !event;
    $('ev-error').textContent = '';
    refreshEditorOptions(event ? event.day : 1, event ? event.month : 1);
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
    var event = LunarEvents.sanitizeEvent({
        id: state.editingId || LunarEvents.newEventId(),
        title: $('ev-title').value,
        calendar: selectedCalendar(),
        month: Number($('ev-month').value),
        day: Number($('ev-day').value),
        alsoInLeapMonth: $('ev-leap').checked,
        notes: $('ev-notes').value
    });
    if (!event) {
        $('ev-error').textContent = 'Check the title and date.';
        return;
    }
    var index = findEventIndex(event.id);
    if (index === -1) state.data.events.push(event);
    else state.data.events[index] = event;
    saveData();
    closeEditor();
    renderUpcoming();
    renderEvents();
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
        renderUpcoming();
        renderEvents();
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

function wireEvents() {
    document.querySelector('.tabs').addEventListener('click', function(e) {
        var tab = e.target.closest('.tab');
        if (tab) showView(tab.getAttribute('data-view'));
    });

    document.querySelector('#view-upcoming .segmented').addEventListener('click', function(e) {
        var seg = e.target.closest('.seg');
        if (!seg) return;
        state.range = seg.getAttribute('data-range');
        localStorage.setItem(RANGE_KEY, state.range);
        renderUpcoming();
    });

    $('upcoming-list').addEventListener('click', function(e) {
        var item = e.target.closest('[data-event-id]');
        if (item) openEditor(item.getAttribute('data-event-id'));
    });
    $('event-list').addEventListener('click', function(e) {
        var card = e.target.closest('[data-event-id]');
        if (card) openEditor(card.getAttribute('data-event-id'));
    });
    $('add-event-btn').addEventListener('click', function() { openEditor(null); });

    $('event-form').addEventListener('submit', saveEditor);
    $('ev-cancel').addEventListener('click', closeEditor);
    $('ev-delete').addEventListener('click', deleteEditing);
    var radios = document.querySelectorAll('input[name="ev-calendar"]');
    for (var i = 0; i < radios.length; i++) {
        radios[i].addEventListener('change', function() {
            refreshEditorOptions(Number($('ev-day').value), Number($('ev-month').value));
        });
    }
    $('ev-month').addEventListener('change', function() {
        refreshEditorOptions(Number($('ev-day').value), Number($('ev-month').value));
    });
    $('ev-day').addEventListener('change', updateEditorPreview);
    $('ev-leap').addEventListener('change', updateEditorPreview);

    $('event-modal').addEventListener('click', function(e) {
        if (e.target === $('event-modal')) closeEditor();
    });
    document.addEventListener('keydown', function(e) {
        if (e.key !== 'Escape') return;
        if (!$('confirm-modal').hidden) $('confirm-modal').hidden = true;
        else if (!$('event-modal').hidden) closeEditor();
    });

    var boxes = document.querySelectorAll('input[data-show]');
    for (var j = 0; j < boxes.length; j++) {
        boxes[j].addEventListener('change', function(e) {
            state.data.settings.show[e.target.getAttribute('data-show')] = e.target.checked;
            saveData();
            renderUpcoming();
        });
    }
    $('language-select').addEventListener('change', function(e) {
        state.data.settings.language = e.target.value === 'en' ? 'en' : 'vi';
        saveData();
        renderUpcoming();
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
            renderUpcoming();
        }
    });
}

function init() {
    loadData();
    wireEvents();
    renderAll();
}

init();

# Event Reminders -- Project Instructions

## Overview

Static web app (HTML/CSS/JS) that lists upcoming Vietnamese lunar and solar calendar events: lunar 1st and 15th, Tết and other festivals, public holidays, Thanh Minh, and personal events such as death anniversaries and birthdays. Personal events live in `localStorage` and are backed up to Google Drive through the SafePlace iframe + postMessage API. Calendar apps get the built-in dates by subscribing to a static `holidays.ics`, and personal events through an `.ics` download.

## Architecture

```
index.html      -- tabs (Calendar, List, My events, Settings), today card, event editor modal, confirm modal, hidden SafePlace iframe
i18n.js         -- UI text in Vietnamese (default) and English. window.I18n
style.css       -- coral on white, light and dark themes via CSS variables, mobile-first; two-panel calendar from 760px
lunar.js        -- lunar/solar conversion (Ho Ngoc Duc's algorithm, UTC+7). window.LunarCal
events.js       -- built-in dates, personal event expansion, validation. window.LunarEvents
ics.js          -- RFC 5545 export (all-day events; VALARMs on personal events only when chosen). window.LunarIcs
ics-import.js   -- reads .ics files into import candidates (no DOM). window.LunarIcsImport
sync.js         -- Google Drive backup via SafePlace postMessage
app.js          -- state, storage, rendering, UI wiring; registers sw.js and shares events with it (syncWidget)
widget-data.js  -- Widgets board card data: today's solar/lunar date and the next personal events. window.WidgetData
sw.js           -- service worker for the Windows Widgets board card only (no fetch handler, no caching)
manifest.webmanifest -- installable app (icons/) with one widget (widgets/today.json template, today-data.json preview, screenshot.png)
holidays.ics    -- generated feed, Vietnamese names (built-ins only, no personal data)
holidays-en.ics -- generated feed, English names
tools/build-holidays.mjs -- regenerates both feeds (rolling window)
tests/*.test.mjs         -- Node tests for lunar.js, events.js, ics.js and the feed window
.github/workflows/holidays.yml -- monthly rebuild of the feeds
```

Scripts load in order: `i18n.js` -> `lunar.js` -> `events.js` -> `ics.js` -> `ics-import.js` -> `sync.js` -> `app.js`. The first five are IIFEs that attach to `window` (or `globalThis` under Node), so the tests import the same files the browser runs.

### Key concepts

- **UTC+7**: Vietnam's lunar calendar uses UTC+7, China's UTC+8. They differ in some years (Tết 1985, 2007, 2030). Never swap in a Chinese calendar library.
- **No lunar RRULE**: calendar apps cannot repeat by the lunar calendar, so every occurrence is expanded to a concrete solar date. Feeds use a rolling window from the same month last year to the end of the same month 14 years ahead; exports cover this year + 10.
- **Rules (yearly)**: lunar day 30 falls back to 29 in a 29-day month; lunar events use the regular month unless `alsoInLeapMonth`; solar Feb 29 becomes Feb 28 in common years. A festival on the 1st or 15th replaces the generic "Mùng 1"/"Rằm" entry.
- **Language and dates**: `settings.language` (`vi` default, `en`) switches all UI text and built-in event names. Never put UI text in HTML or JS directly: add a key to both languages in `i18n.js` (the i18n test checks keys, placeholders and every `data-i18n` in index.html) and use `t(key, params)` or a `data-i18n` / `data-i18n-aria` / `data-i18n-title` attribute. The HTML holds the Vietnamese text as the pre-script default. `settings.dateFormat` (`dmy` = dd/mm/yyyy default, `mdy`, `ymd`) drives every solar date through `fmtSolar`/`numDate`; lunar dates are always day/month. Both settings are part of the Drive backup. `<input type="date">` still shows the device's own format.
- **Data**: `localStorage['event_reminders_data']` = `{ settings: { language, dateFormat, show: { personal, festival, holiday, term, monthly } }, events: [...] }`. Always pass stored or restored data through `LunarEvents.sanitizeData()`, which keeps only the fields each repeat uses:
  - `yearly` (default when `repeat` is missing, i.e. data from before repeats): `calendar`, `month`, `day`, `alsoInLeapMonth`
  - `monthly`: `calendar`, `day`. Lunar covers every lunar month including leap ones, day 30 falls back to 29; solar day 29-31 falls back to the month's last day
  - `weekly`: `weekday` (0 = Monday, the same as `JDN % 7`); `calendar` is stored as `solar`
  - `once`: `calendar`, `year`, `month`, `day`, `leap` (lunar only). The date must exist: the leap month must be in that year and day 30 only in a 30-day month
  Every event also has `id`, `title`, `repeat`, `notes`. Repeating events (not `once`) may have `startDate` and/or `endDate` (`YYYY-MM-DD` solar, inclusive, end not before start) that limit `addPersonal` and `nextOccurrence`.
- **Editor**: switching Repeats or Lunar/Solar keeps the same real day (`editorAnchorJd`, `valuesFromJd`).
- **Views**: Calendar (month grid with lunar day under each date, Monday first, dots for personal/festival/holiday/term, lunar 1st and 15th marked in coral; a coral panel lists the selected day's events, then "Later in <month>" with the rest of the shown month's events and "in N days" counted from today; tapping one selects that day), List (this/next week or month as a timeline, next non-monthly event highlighted), My events, Settings. New events from a day panel are prefilled with that day's lunar date. Switching Lunar/Solar in the editor converts the day/month to the same real day (the day the form was opened from while the fields still match it, else the next occurrence) and shows a "Converted from" hint.
- **Layout details**: List and My events show a one-line today strip; a floating + button (hidden in Settings) adds an event for today, or for the selected day in the Calendar view. The calendar has month arrows and horizontal swipe (`stepMonth`) besides the month strip. In List, the next non-monthly event gets a left bar and a "Tiếp theo" badge. My events shows an AL/DL badge per event.
- **Event form**: leap-month and start/end dates sit under "Thêm tùy chọn" (`renderMoreOptions`), opened automatically when set; one-time events show their leap choice directly. Start/end use day/month/year dropdowns ordered by the date format (`fillDateSelects`/`readDateSelects`); a partly filled date is an error on save.
- **Backup reminder**: `saveData` sets `event_reminders_dirty`; a successful Drive backup (`onBackupSaved`, called from `sync.js`) stores `event_reminders_last_backup` and clears it. My events shows a banner while there are events and no backup or unsaved changes; Settings shows the last backup time.
- **Device-only keys** (not backed up): `event_reminders_view`, `event_reminders_range`, `event_reminders_theme` (`light`/`dark`, absent = follow the device), `event_reminders_accent` (`#rrggbb`, absent = default coral `#ff8794`), `event_reminders_last_backup`, `event_reminders_dirty`, `event_reminders_notify` (`1` = daily notification on), `event_reminders_notified` (JDN of the last day handled), `event_reminders_ics_alarm` (key of `LunarIcs.ALARMS`, absent = none). An inline script in `<head>` applies theme and accent before first paint; it defines `applyAccentColor(hex)`, which `app.js` also uses.
- **Theme color and contrast**: `applyAccentColor(hex)` in index.html computes, for any chosen color, shades that reach WCAG AA 4.5:1: `--accent-fill` / `--accent-fill-grad` (surfaces that carry text: panels, today card, selected day, active segments, primary buttons), `--accent-chip` (pills on those surfaces), `--accent-text-light` / `--accent-text-dark` (accent-colored text on light / dark cards; `--accent-strong` picks the one for the theme), and `--on-accent` (white, or dark when the color's luminance is above 0.45). `--accent` itself is decoration only (dots' glow, shadows): never put text on it or in it. Never lower contrast with `opacity` on text; use `--muted`. Greys `--muted` / `--faint` are chosen to reach 4.5:1 on cards in both themes.
- **Dialogs**: the event editor (`role="dialog"`) and confirm (`role="alertdialog"`) open with `openModal` and close with `closeModal`, which keep Tab inside the dialog (`trapFocus`) and return focus to the opener.
- **Today vs selected**: today has a ring (`--accent-strong`), the selected day is filled, Sundays only color the number.
- **.ics export** (`LunarEvents.exportEntries`, Settings > Download .ics): weekly and solar monthly/yearly events become one entry with an `RRULE` (`rruleFor`), starting on their first date in the export window and repeating past it; `endDate` becomes `UNTIL`. Solar day 29-31 uses `BYMONTHDAY=28..d;BYSETPOS=-1` and Feb 29 yearly uses `BYMONTHDAY=-1`, to match the app's fallback to the month end. Lunar repeats, one-time events and built-ins stay one entry per day (RRULE has no lunar form that Google or Outlook support). Rule strings are cross-checked against python-dateutil; keep `tests/repeat.test.mjs` in step when changing them.
- **.ics import** (Settings > Nhập tệp .ics, `LunarIcsImport.readIcs`, preview in `renderImport`): the file is read in the browser only (max 2 MB, 500 candidates). Each VEVENT becomes a candidate with a solar form and, except weekly, a lunar form for the same real day; the "Âm lịch" switch picks one. Lunar conversion uses the event's DTSTART, i.e. the year it was entered, which is how a death anniversary saved as a solar date in Google becomes the right lunar date. Titles with "Giỗ"/"Rằm"/"Âm lịch" start switched to lunar. Simple YEARLY/MONTHLY/WEEKLY rules (INTERVAL 1, no COUNT/BYDAY positions) map to repeats, UNTIL to the end date; anything else imports its first date as a one-time event, flagged. This app's own export is recognized by UID: built-ins are skipped, per-date entries of one event are regrouped into a lunar yearly or monthly event. Duplicates (same title and rule after `sanitizeEvent`) start unticked; timed one-off entries too. Cancelled events and changed single occurrences (RECURRENCE-ID) are skipped.
- **Daily notification** (Settings > Thông báo, off by default): `checkNotify` runs on start, on visibility change and every minute; once a day from `NOTIFY_HOUR` (8:00) while the app is open it shows today's and tomorrow's titles from `LunarEvents.dueSoon` (every category shown per Show settings), through the service worker's `showNotification` so `notificationclick` focuses or opens the app. A day with nothing due is still marked handled. Turning it on asks for permission; denied shows a hint and keeps it off. There is no notification while the app is closed (no push server, on purpose).
- **Export reminders** (Settings > Nhắc trong lịch): `LunarIcs.ALARMS` maps none/sameDay/dayBefore/both to VALARM triggers relative to the all-day start (`PT8H` = 8:00 on the day, `-PT16H` = 8:00 the day before), added to personal events only, series included. Google Calendar ignores VALARM on import; iPhone and Outlook use it. The import skips VALARM, so such exports still re-import.
- **Stable UIDs**: `<kind>-<key or event id>-<YYYYMMDD>@event-reminders`, so re-importing updates rather than duplicates (where the calendar app supports it).
- **Windows Widgets board card** (experimental): installing the app from Edge offers a "Hôm nay" card in Win+W with today's weekday, dd/mm/yyyy date, lunar date with can-chi year, Rằm/Mùng 1, and the next 3 personal events within 60 days (title, weekday and day/month in the chosen format, "Ngày mai"/"còn N ngày"). It is an Adaptive Card (`widgets/today.json`), filled by `sw.js` with `WidgetData.today(new Date(), data)` on install, resume, periodic sync (hourly hint) and a `refresh-widget` message. A service worker cannot read localStorage, so `saveData` and `init` call `syncWidget`, which writes the events (without notes) and the date format to Cache Storage `event-reminders-widget` / `widget-events.json` on this device and posts `refresh-widget`; the service worker passes them through `sanitizeData`. Until the app has been opened once after install the card says so. Vietnamese only. Microsoft's docs list Developer Mode and WinAppSDK 1.2 for testing; whether ordinary users need them is unverified. `widgets/today-data.json` (picker preview) must equal `WidgetData.today` for the sample in `tests/widget.test.mjs`. Icons and the screenshot were rendered with headless Edge.
- **Privacy**: the repo and Pages site are public. Personal events never go into the repo or the feeds; the widget copy stays in this browser's Cache Storage.

### SafePlace postMessage protocol

Same as car-nav and music-player. Data is stored at `SafePlace/event-reminders/events.json`. Restore merges by event id (new ids added, same ids replaced) and takes the backup's settings.

## Development

### Local server

```bash
cd C:\04.Confidential\Projects\event-reminders
python -m http.server 3005 --bind 127.0.0.1
```

Open `http://localhost:3005`. Google Drive backup only works on `https://dat5ngon.github.io` (SafePlace is same-origin only).

### Tests

```bash
node --test tests/*.test.mjs
```

Pass the test files, never the folder: `node --test tests/` fails with 0 tests run.

Covers published Tết and festival dates, UTC+7 vs UTC+8 differences, leap months, a round trip of every day 1900-2100, event expansion, validation and ICS output.

### Feeds

```bash
node tools/build-holidays.mjs            # window for the current month
node tools/build-holidays.mjs 2027-03    # window for a given month
```

The GitHub Action runs this on the 1st of every month and commits the result, so the feed gains a month at the end and drops one at the start. Rebuilding within the same month gives an identical file (DTSTAMP is the 1st of the build month). GitHub disables scheduled workflows after 60 days without repo activity; if that happens, re-enable it in the Actions tab.

### Deployment

Hosted on GitHub Pages from the `main` branch root.

```bash
git add -A && git commit -m "description" && git push
```

GitHub Pages URL: `https://dat5ngon.github.io/event-reminders/`

### Repository

- **Personal GitHub**: `dat5ngon/event-reminders`
- **Branch**: `main`
- **Related project**: `dat5ngon/safe-place` (Google Drive storage API)

## Coding guidelines

1. **No build tools** -- vanilla HTML/CSS/JS, no npm, no bundlers. Node is only used for tests and the feed builder.
2. **No frameworks** -- DOM manipulation only. Build DOM with `textContent`, never `innerHTML` with user data.
3. **ES5-style** -- `var`, `function`, promise chains, matching the other apps.
4. **No OAuth here** -- Google Drive goes through the SafePlace iframe.
5. **After changing lunar.js or events.js**, run the tests and rebuild the feeds.
6. **Theme**: light background `#f1efed`, white cards, accent surfaces from `--accent-fill-grad` (default coral `#ff8794`, deepened to `#ad5c65` where text sits on it), Roboto/system font, light weight for big headings. The dark theme swaps the neutrals and uses `--accent-text-dark` for accent text. Change colors through the CSS variables in `:root` and `applyAccentColor`.

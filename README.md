# Event Reminders

See what's coming up this week or next month on both the solar and the Vietnamese lunar calendar: Mùng 1 and Rằm, Tết and other festivals, public holidays, and your own dates such as death anniversaries and birthdays.

**Open the app:** https://dat5ngon.github.io/event-reminders/

## Features

- **Vietnamese or English**: the app is in Vietnamese by default and shows dates as dd/mm/yyyy. Change the language or the date format (dd/mm/yyyy, mm/dd/yyyy, yyyy-mm-dd) in Settings.
- **Upcoming**: events for this week, next week, this month or next month, grouped by day with the lunar date.
- **My events**: add events that happen once or repeat weekly, monthly or yearly, on lunar or solar dates. Lunar day 30 moves to day 29 in a short month. A yearly lunar event can also repeat in the leap month.
- **Import from other calendars**: choose an `.ics` file from Google Calendar, iPhone, Outlook or this app. A preview lets you pick events and switch death anniversaries to the lunar calendar; the date you originally entered is converted to its lunar day.
- **Windows widget (experimental)**: install the app from Microsoft Edge (menu, Apps, Install this site as an app), then open the Widgets board (Win+W), choose Add widgets and pick "Hôm nay". The card shows today's date, the lunar date, Rằm or Mùng 1, and your next 3 events within 60 days. Open the app once after installing so the card can see your events; after that it follows every change you make.
- **Notifications** (off by default): turn on "Thông báo" in Settings to get one notification a day, from 8:00 while the app is open, listing today's and tomorrow's events. Nothing is shown while the app is closed.
- **Reminders in your calendar**: when downloading the `.ics` file, choose a reminder for your own events (8:00 on the day, the day before, or both). iPhone and Outlook use it; Google Calendar uses its own default notifications instead.
- **Google Drive backup**: back up and restore your events through [Safe Place](https://dat5ngon.github.io/safe-place/).
- **Calendar sync**:
  - Subscribe to the built-in dates (no personal data) in Google Calendar, iPhone or Outlook:
    - Vietnamese names: `https://dat5ngon.github.io/event-reminders/holidays.ics`
    - English names: `https://dat5ngon.github.io/event-reminders/holidays-en.ics`
  - Download your own events as an `.ics` file and import it. Import again after you change them. Weekly events and solar monthly or yearly events come in as one repeating calendar entry; lunar dates come in one entry per year or month, because calendar apps cannot repeat by the lunar calendar.

## How to subscribe

| Calendar | Steps |
|---|---|
| Google Calendar | On the web: Settings, Add calendar, From URL. Paste the feed link. It then shows on Android too. |
| iPhone / iPad | Settings, Calendar, Accounts, Add Account, Other, Add Subscribed Calendar. |
| Outlook / Windows | Outlook: Add calendar, Subscribe from web. |

Calendar apps refresh subscriptions on their own schedule (Google can take a day).

## Privacy

Your events stay in your browser (the widget reads a copy kept in the same browser) and, if you back them up, in your own Google Drive. The public feeds contain only the built-in dates.

## Accuracy

Dates use the Vietnamese lunar calendar (UTC+7), which differs from the Chinese one in some years (for example Tết 2030 is Feb 2 in Vietnam and Feb 3 in China).

// Event Reminders -- UI text in Vietnamese (default) and English.
// Exposes window.I18n: t(key, params) for text, list(key) for arrays, applyToDom() for [data-i18n*] elements.

(function(root) {
    'use strict';

    var STRINGS = {
        vi: {
            appSubtitle: 'Lịch dương & âm',
            tabCalendar: 'Lịch',
            tabList: 'Danh sách',
            tabEvents: 'Sự kiện của tôi',
            tabSettings: 'Cài đặt',
            todayLabel: 'Hôm nay',
            addEvent: 'Thêm sự kiện',
            addOnDay: '+ Thêm sự kiện vào ngày này',
            todayBtn: 'Hôm nay',
            prevYear: 'Năm trước',
            nextYear: 'Năm sau',
            month: 'Tháng',
            range: 'Khoảng thời gian',
            thisWeek: 'Tuần này',
            nextWeek: 'Tuần sau',
            thisMonth: 'Tháng này',
            nextMonth: 'Tháng sau',
            upcomingRange: 'Sự kiện sắp tới  ·  {range}',
            nothingInRange: 'Không có sự kiện nào trong khoảng này.',
            eventsSection: 'Sự kiện của bạn, gần nhất trước',
            noEventsYet: 'Chưa có sự kiện. Nhấn + để thêm ngày giỗ, sinh nhật và các ngày khác.',
            noEvents: 'Không có sự kiện',
            laterIn: 'Sau đó trong {month}',
            todayWeekday: 'Hôm nay, {weekday}',

            catPersonal: 'Sự kiện của tôi',
            catFestival: 'Lễ tết',
            catHoliday: 'Ngày lễ',
            catTerm: 'Tiết khí',
            catMonthly: 'Ngày âm lịch',

            relToday: 'Hôm nay',
            relTomorrow: 'Ngày mai',
            relYesterday: 'Hôm qua',
            relIn: 'còn {n} ngày',
            relAgo: '{n} ngày trước',
            lunarShort: 'Âm lịch {d}/{m}',
            leapSuffix: ' nhuận',

            next: 'Lần tới: {date} ({rel})',
            passed: 'Đã qua: {date}',
            endedOn: 'Đã kết thúc ngày {date}',
            noDateNextYear: 'Không có ngày nào trong năm tới',
            datePassed: 'Ngày này đã qua: {date} ({rel})',

            ruleWeekly: 'Mỗi {weekday}',
            ruleMonthlyLunar: 'Ngày {d} âm lịch hằng tháng',
            ruleMonthlySolar: 'Ngày {d} hằng tháng',
            ruleOnceLunar: 'Một lần, âm lịch {date}',
            ruleOnceSolar: 'Một lần, {date}',
            ruleYearlyLunar: 'Âm lịch {date} hằng năm',
            ruleYearlySolar: 'Hằng năm vào {date}',
            ruleAlsoLeap: ', cả tháng nhuận',
            ruleFrom: ', từ {date}',
            ruleUntil: ', đến {date}',

            editEvent: 'Sửa sự kiện',
            fTitle: 'Tiêu đề',
            fRepeats: 'Lặp lại',
            once: 'Một lần',
            weekly: 'Hằng tuần',
            monthly: 'Hằng tháng',
            yearly: 'Hằng năm',
            fCalendar: 'Lịch',
            lunar: 'Âm lịch',
            solar: 'Dương lịch',
            fEvery: 'Vào',
            fDay: 'Ngày',
            fMonth: 'Tháng',
            fYear: 'Năm',
            fStarts: 'Bắt đầu (không bắt buộc)',
            fEnds: 'Kết thúc (không bắt buộc)',
            fNotes: 'Ghi chú',
            monthOptionLunar: 'Tháng {m}',
            monthOptionSolar: 'Tháng {m}',
            leapYearly: 'Cả tháng nhuận khi năm có tháng nhuận',
            leapOnce: 'Năm {year} có hai tháng {m}: chọn tháng {m} nhuận (tháng thứ hai)',
            convertedFrom: 'Đã đổi từ {what}',
            convertedLeap: ', tháng nhuận',
            descMonthlyLunar: 'ngày {d} âm lịch',
            descMonthlySolar: 'ngày {d}',
            descLunar: 'âm lịch {date}',

            delete: 'Xóa',
            cancel: 'Hủy',
            save: 'Lưu',
            ok: 'OK',
            errTitle: 'Nhập tiêu đề.',
            errEndBeforeStart: 'Ngày kết thúc trước ngày bắt đầu.',
            errCheck: 'Kiểm tra lại tiêu đề và ngày.',
            toastSaved: 'Đã lưu "{title}"',
            toastDeleted: 'Đã xóa "{title}"',
            deleteTitle: 'Xóa sự kiện',
            deleteConfirm: 'Xóa "{title}"?',
            saveFailed: 'Không lưu được: {error}',

            exportNone: 'Chưa có sự kiện để xuất. Hãy thêm ở mục Sự kiện của tôi.',
            exportDone: 'Đã tải {n} mục{series} ({from}-{to})',
            exportSeries: ', {n} lặp lại',
            copied: 'Đã sao chép',
            copyFailed: 'Không sao chép được. Hãy chọn liên kết và sao chép thủ công.',
            copyUnavailable: 'Không thể sao chép ở đây. Hãy chọn liên kết và sao chép thủ công.',

            appearance: 'Giao diện',
            theme: 'Chủ đề',
            themeSystem: 'Theo thiết bị',
            themeLight: 'Sáng',
            themeDark: 'Tối',
            themeColor: 'Màu chủ đạo',
            custom: 'Tùy chọn',
            customColor: 'Màu tùy chọn',
            language: 'Ngôn ngữ',
            dateFormat: 'Định dạng ngày',
            show: 'Hiển thị',
            showPersonal: 'Sự kiện của tôi',
            showFestival: 'Lễ tết âm lịch (Tết, Trung Thu, Vu Lan...)',
            showMonthly: 'Mùng 1 và Rằm hằng tháng',
            showHoliday: 'Ngày lễ dương lịch',
            showTerm: 'Tiết Thanh Minh',
            backupTitle: 'Sao lưu Google Drive',
            backupHintBefore: 'Lưu sự kiện và cài đặt vào ',
            backupHintAfter: '. Hãy đăng nhập Safe Place trước.',
            backup: 'Sao lưu',
            restore: 'Khôi phục',
            calTitle: 'Thêm vào lịch trên điện thoại hoặc máy tính',
            subscribeStrong: 'Ngày lễ và ngày âm lịch',
            subscribeHint: ' (không có dữ liệu cá nhân): đăng ký một lần, lịch sẽ tự cập nhật.',
            copy: 'Sao chép',
            subscribeHow: 'Google Calendar (web): Lịch khác, Từ URL. iPhone: Cài đặt, Lịch, Tài khoản, Thêm lịch đã đăng ký. Outlook: Thêm lịch, Đăng ký từ web.',
            myEventsStrong: 'Sự kiện của tôi',
            myEventsHint: ': tải tệp về rồi nhập vào lịch. Nhập lại sau khi thay đổi sự kiện.',
            exportBuiltins: 'Gồm cả ngày lễ và ngày âm lịch (bỏ qua nếu đã đăng ký ở trên)',
            download: 'Tải tệp .ics',

            syncConnTitle: 'Lỗi kết nối',
            syncConnMsg: 'Không kết nối được với Safe Place.',
            openSafePlace: 'Mở Safe Place',
            syncFailed: 'Đồng bộ thất bại: {error}',
            unknownError: 'lỗi không xác định',
            signInTitle: 'Cần đăng nhập',
            signInMsg: 'Hãy đăng nhập Safe Place rồi thử lại.',
            backingUp: 'Đang sao lưu lên Google Drive...',
            backedUp: 'Đã sao lưu {n} sự kiện',
            loadingBackup: 'Đang tải từ Google Drive...',
            noBackup: 'Không tìm thấy bản sao lưu trên Google Drive',
            restored: 'Đã khôi phục: {added} mới, {updated} cập nhật',
            restoredSkipped: ', bỏ qua {n} (không hợp lệ)',

            weekdaysFull: ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'],
            weekdaysShort: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
            monthsLong: ['tháng 1', 'tháng 2', 'tháng 3', 'tháng 4', 'tháng 5', 'tháng 6', 'tháng 7', 'tháng 8', 'tháng 9', 'tháng 10', 'tháng 11', 'tháng 12'],
            monthsStrip: ['TH1', 'TH2', 'TH3', 'TH4', 'TH5', 'TH6', 'TH7', 'TH8', 'TH9', 'TH10', 'TH11', 'TH12'],
            monthsSolar: ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'],
            swatchNames: ['San hô', 'Hồng', 'Cam', 'Vàng', 'Xanh lá', 'Xanh ngọc', 'Xanh dương', 'Tím', 'Xám']
        },
        en: {
            appSubtitle: 'Solar & lunar calendar',
            tabCalendar: 'Calendar',
            tabList: 'List',
            tabEvents: 'My events',
            tabSettings: 'Settings',
            todayLabel: 'Today',
            addEvent: 'Add event',
            addOnDay: '+ Add event on this day',
            todayBtn: 'Today',
            prevYear: 'Previous year',
            nextYear: 'Next year',
            month: 'Month',
            range: 'Range',
            thisWeek: 'This week',
            nextWeek: 'Next week',
            thisMonth: 'This month',
            nextMonth: 'Next month',
            upcomingRange: 'Upcoming events  ·  {range}',
            nothingInRange: 'Nothing in this range.',
            eventsSection: 'Your events, soonest first',
            noEventsYet: 'No events yet. Tap + to add death anniversaries, birthdays and other dates.',
            noEvents: 'No events',
            laterIn: 'Later in {month}',
            todayWeekday: 'Today, {weekday}',

            catPersonal: 'My event',
            catFestival: 'Festival',
            catHoliday: 'Holiday',
            catTerm: 'Solar term',
            catMonthly: 'Lunar day',

            relToday: 'Today',
            relTomorrow: 'Tomorrow',
            relYesterday: 'Yesterday',
            relIn: 'in {n} days',
            relAgo: '{n} days ago',
            lunarShort: 'Lunar {d}/{m}',
            leapSuffix: ' (leap)',

            next: 'Next: {date} ({rel})',
            passed: 'Passed: {date}',
            endedOn: 'Ended on {date}',
            noDateNextYear: 'No date in the next year',
            datePassed: 'This date has passed: {date} ({rel})',

            ruleWeekly: 'Every {weekday}',
            ruleMonthlyLunar: 'Lunar day {d} of every month',
            ruleMonthlySolar: 'Day {d} of every month',
            ruleOnceLunar: 'Once, lunar {date}',
            ruleOnceSolar: 'Once, {date}',
            ruleYearlyLunar: 'Lunar {date} every year',
            ruleYearlySolar: 'Every year on {date}',
            ruleAlsoLeap: ', also in the leap month',
            ruleFrom: ', from {date}',
            ruleUntil: ', until {date}',

            editEvent: 'Edit event',
            fTitle: 'Title',
            fRepeats: 'Repeats',
            once: 'Once',
            weekly: 'Weekly',
            monthly: 'Monthly',
            yearly: 'Yearly',
            fCalendar: 'Calendar',
            lunar: 'Lunar',
            solar: 'Solar',
            fEvery: 'Every',
            fDay: 'Day',
            fMonth: 'Month',
            fYear: 'Year',
            fStarts: 'Starts (optional)',
            fEnds: 'Ends (optional)',
            fNotes: 'Notes',
            monthOptionLunar: '{m}',
            monthOptionSolar: '{m}',
            leapYearly: 'Also in the leap month when the year has one',
            leapOnce: '{year} has two month {m}s: use the leap (second) one',
            convertedFrom: 'Converted from {what}',
            convertedLeap: ', a leap month',
            descMonthlyLunar: 'lunar day {d}',
            descMonthlySolar: 'day {d}',
            descLunar: 'lunar {date}',

            delete: 'Delete',
            cancel: 'Cancel',
            save: 'Save',
            ok: 'OK',
            errTitle: 'Enter a title.',
            errEndBeforeStart: 'The end date is before the start date.',
            errCheck: 'Check the title and date.',
            toastSaved: 'Saved "{title}"',
            toastDeleted: 'Deleted "{title}"',
            deleteTitle: 'Delete event',
            deleteConfirm: 'Delete "{title}"?',
            saveFailed: 'Could not save: {error}',

            exportNone: 'No events to export. Add some under My events.',
            exportDone: 'Downloaded {n} entries{series} ({from}-{to})',
            exportSeries: ', {n} repeating',
            copied: 'Copied',
            copyFailed: 'Copy failed. Select the link and copy it manually.',
            copyUnavailable: 'Copy is not available here. Select the link and copy it manually.',

            appearance: 'Appearance',
            theme: 'Theme',
            themeSystem: 'Same as device',
            themeLight: 'Light',
            themeDark: 'Dark',
            themeColor: 'Theme color',
            custom: 'Custom',
            customColor: 'Custom theme color',
            language: 'Language',
            dateFormat: 'Date format',
            show: 'Show',
            showPersonal: 'My events',
            showFestival: 'Lunar festivals (Tết, Trung Thu, Vu Lan...)',
            showMonthly: 'Lunar 1st and 15th (Mùng 1, Rằm)',
            showHoliday: 'Solar holidays',
            showTerm: 'Thanh Minh',
            backupTitle: 'Google Drive backup',
            backupHintBefore: 'Saves your events and settings to ',
            backupHintAfter: '. Sign in to Safe Place first.',
            backup: 'Back up',
            restore: 'Restore',
            calTitle: 'Add to your phone or PC calendar',
            subscribeStrong: 'Holidays and lunar days',
            subscribeHint: ' (no personal data): subscribe once and the calendar stays up to date.',
            copy: 'Copy',
            subscribeHow: 'Google Calendar (web): Other calendars, From URL. iPhone: Settings, Calendar, Accounts, Add Subscribed Calendar. Outlook: Add calendar, Subscribe from web.',
            myEventsStrong: 'My events',
            myEventsHint: ': download a file and import it. Import again after you change events.',
            exportBuiltins: 'Also include holidays and lunar days (skip if you subscribed above)',
            download: 'Download .ics',

            syncConnTitle: 'Connection issue',
            syncConnMsg: 'Could not connect to Safe Place.',
            openSafePlace: 'Open Safe Place',
            syncFailed: 'Sync failed: {error}',
            unknownError: 'unknown error',
            signInTitle: 'Sign in required',
            signInMsg: 'Sign in to Safe Place first, then try again.',
            backingUp: 'Backing up to Google Drive...',
            backedUp: 'Backed up {n} events',
            loadingBackup: 'Loading from Google Drive...',
            noBackup: 'No backup found on Google Drive',
            restored: 'Restored: {added} new, {updated} updated',
            restoredSkipped: ', {n} skipped (invalid)',

            weekdaysFull: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
            weekdaysShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            monthsLong: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
            monthsStrip: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
            monthsSolar: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
            swatchNames: ['Coral', 'Rose', 'Orange', 'Gold', 'Green', 'Teal', 'Blue', 'Purple', 'Slate']
        }
    };

    var current = 'vi';

    function setLanguage(lang) {
        current = STRINGS[lang] ? lang : 'vi';
    }

    function language() {
        return current;
    }

    // Text for key with {name} placeholders filled from params; falls back to English, then the key itself
    function t(key, params) {
        var s = STRINGS[current][key];
        if (s === undefined) s = STRINGS.en[key];
        if (typeof s !== 'string') return key;
        return s.replace(/\{(\w+)\}/g, function(match, name) {
            return params && params[name] !== undefined ? String(params[name]) : match;
        });
    }

    function list(key) {
        return STRINGS[current][key] || STRINGS.en[key];
    }

    // Fills [data-i18n] text and [data-i18n-aria] / [data-i18n-title] attributes, and sets <html lang>
    function applyToDom(doc) {
        var i;
        var nodes = doc.querySelectorAll('[data-i18n]');
        for (i = 0; i < nodes.length; i++) nodes[i].textContent = t(nodes[i].getAttribute('data-i18n'));
        nodes = doc.querySelectorAll('[data-i18n-aria]');
        for (i = 0; i < nodes.length; i++) nodes[i].setAttribute('aria-label', t(nodes[i].getAttribute('data-i18n-aria')));
        nodes = doc.querySelectorAll('[data-i18n-title]');
        for (i = 0; i < nodes.length; i++) nodes[i].setAttribute('title', t(nodes[i].getAttribute('data-i18n-title')));
        doc.documentElement.setAttribute('lang', current);
    }

    root.I18n = {
        STRINGS: STRINGS,
        setLanguage: setLanguage,
        language: language,
        t: t,
        list: list,
        applyToDom: applyToDom
    };
})(typeof window !== 'undefined' ? window : globalThis);

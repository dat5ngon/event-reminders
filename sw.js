// Event Reminders -- service worker for the Windows Widgets board card and notification clicks; no fetch handler, so no page files are cached.
// The page copies its events into WIDGET_CACHE (see syncWidget in app.js), because a service worker cannot read localStorage.
// Widget API: https://learn.microsoft.com/microsoft-edge/progressive-web-apps/how-to/widgets

importScripts('lunar.js', 'events.js', 'widget-data.js');

var TODAY_TAG = 'today';
var WIDGET_CACHE = 'event-reminders-widget';
var WIDGET_DATA_KEY = 'widget-events.json';

self.addEventListener('install', function() {
    self.skipWaiting();
});

self.addEventListener('activate', function(event) {
    event.waitUntil(self.clients.claim().then(updateAll));
});

self.addEventListener('widgetinstall', function(event) {
    event.waitUntil(onWidgetInstall(event.widget));
});

self.addEventListener('widgetresume', function(event) {
    event.waitUntil(renderWidget(event.widget));
});

self.addEventListener('widgetuninstall', function(event) {
    event.waitUntil(onWidgetUninstall(event.widget));
});

self.addEventListener('widgetclick', function(event) {
    if (event.action === 'open') {
        event.waitUntil(self.clients.openWindow('./'));
    }
});

// A click on the daily notification focuses the open app, or opens it
self.addEventListener('notificationclick', function(event) {
    event.notification.close();
    event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list) {
        return list.length ? list[0].focus() : self.clients.openWindow('./');
    }));
});

// The page asks for a refresh after every save
self.addEventListener('message', function(event) {
    if (event.data === 'refresh-widget') {
        event.waitUntil(updateAll());
    }
});

self.addEventListener('periodicsync', function(event) {
    if (event.tag === TODAY_TAG) {
        event.waitUntil(updateAll());
    }
});

function onWidgetInstall(widget) {
    var sync = self.registration.periodicSync;
    var register = sync && widget.definition.update
        ? sync.register(widget.definition.tag, { minInterval: widget.definition.update * 1000 }).catch(function() {})
        : Promise.resolve();
    return register.then(function() { return renderWidget(widget); });
}

function onWidgetUninstall(widget) {
    var sync = self.registration.periodicSync;
    if (sync && widget.instances.length === 1) {
        return sync.unregister(widget.definition.tag).catch(function() {});
    }
    return Promise.resolve();
}

// Events the page shared, or null when it has not shared any yet
function readEvents() {
    return caches.open(WIDGET_CACHE)
        .then(function(cache) { return cache.match(WIDGET_DATA_KEY); })
        .then(function(res) { return res ? res.json() : null; })
        .catch(function() { return null; });
}

function renderWidget(widget) {
    return Promise.all([
        fetch(widget.definition.msAcTemplate).then(function(res) { return res.text(); }),
        readEvents()
    ]).then(function(parts) {
        return self.widgets.updateByTag(widget.definition.tag, {
            template: parts[0],
            data: JSON.stringify(self.WidgetData.today(new Date(), parts[1]))
        });
    });
}

function updateAll() {
    if (!self.widgets) {
        return Promise.resolve();
    }
    return self.widgets.getByTag(TODAY_TAG).then(function(widget) {
        return widget ? renderWidget(widget) : undefined;
    });
}

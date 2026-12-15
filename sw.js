// Event Reminders -- service worker. Only serves the Windows Widgets board card; no fetch handler, so nothing is cached.
// Widget API: https://learn.microsoft.com/microsoft-edge/progressive-web-apps/how-to/widgets

importScripts('lunar.js', 'widget-data.js');

var TODAY_TAG = 'today';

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

function renderWidget(widget) {
    return fetch(widget.definition.msAcTemplate)
        .then(function(res) { return res.text(); })
        .then(function(template) {
            return self.widgets.updateByTag(widget.definition.tag, {
                template: template,
                data: JSON.stringify(self.WidgetData.today(new Date()))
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

// Event Reminders -- Google Drive backup via SafePlace iframe + postMessage
// Same protocol as car-nav and music-player. Stores SafePlace/event-reminders/events.json

var SP_ORIGIN = 'https://dat5ngon.github.io';
var SP_URL = 'https://dat5ngon.github.io/safe-place/';
var SP_FRAME_ID = 'safePlaceFrame';
var SP_APP_NAME = 'event-reminders';
var SP_FILENAME = 'events.json';
var SP_TIMEOUT = 10000;

function spRequest(action, params) {
    params = params || {};
    return new Promise(function(resolve, reject) {
        var frame = document.getElementById(SP_FRAME_ID);
        if (!frame || !frame.contentWindow) {
            reject(new Error('SafePlace iframe not available'));
            return;
        }
        var id = 'sp_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
        var timeout = setTimeout(function() {
            window.removeEventListener('message', handler);
            reject(new Error('SafePlace not responding'));
        }, SP_TIMEOUT);

        function handler(event) {
            if (event.origin !== SP_ORIGIN) return;
            var msg = event.data;
            if (!msg || msg.type !== 'safeplace-response' || msg.id !== id) return;
            clearTimeout(timeout);
            window.removeEventListener('message', handler);
            if (msg.ok) resolve(msg);
            else reject(new Error(msg.error || 'Unknown error'));
        }

        window.addEventListener('message', handler);
        var payload = { type: 'safeplace-request', id: id, action: action };
        for (var key in params) {
            if (params.hasOwnProperty(key)) payload[key] = params[key];
        }
        frame.contentWindow.postMessage(payload, SP_ORIGIN);
    });
}

function spPing() {
    return spRequest('ping').then(function() {
        return true;
    }).catch(function() {
        return false;
    });
}

function handleSyncError(err) {
    var msg = err && err.message ? err.message : '';
    if (msg.toLowerCase().indexOf('not authenticated') !== -1) {
        promptSafePlaceSignIn();
    } else if (msg.indexOf('not responding') !== -1) {
        showConfirmDialog(I18n.t('syncConnTitle'), I18n.t('syncConnMsg'), function() {
            window.open(SP_URL, '_blank');
        }, I18n.t('openSafePlace'));
    } else {
        showToast(I18n.t('syncFailed', { error: msg || I18n.t('unknownError') }), 'error');
    }
}

function promptSafePlaceSignIn() {
    showConfirmDialog(
        I18n.t('signInTitle'),
        I18n.t('signInMsg'),
        function() {
            window.open(SP_URL, '_blank');
            // Reload the iframe when the user comes back so it picks up the new sign-in
            var onFocus = function() {
                window.removeEventListener('focus', onFocus);
                var frame = document.getElementById(SP_FRAME_ID);
                if (frame) frame.src = frame.src;
            };
            window.addEventListener('focus', onFocus);
        },
        I18n.t('openSafePlace')
    );
}

function syncExport() {
    showToast(I18n.t('backingUp'));
    spPing().then(function(ok) {
        if (!ok) {
            promptSafePlaceSignIn();
            return;
        }
        var payload = {
            version: 1,
            exportedAt: new Date().toISOString(),
            settings: state.data.settings,
            events: state.data.events
        };
        return spRequest('save', { app: SP_APP_NAME, filename: SP_FILENAME, data: payload }).then(function() {
            onBackupSaved();
            showToast(I18n.t('backedUp', { n: state.data.events.length }), 'success');
        });
    }).catch(handleSyncError);
}

// Restore merges by event id: new events are added, events with the same id are replaced by the backup
function syncImport() {
    showToast(I18n.t('loadingBackup'));
    spPing().then(function(ok) {
        if (!ok) {
            promptSafePlaceSignIn();
            return;
        }
        return spRequest('load', { app: SP_APP_NAME, filename: SP_FILENAME }).then(function(result) {
            if (!result.data) {
                showToast(I18n.t('noBackup'), 'error');
                return;
            }
            var parsed = LunarEvents.sanitizeData(result.data);
            var added = 0;
            var updated = 0;
            parsed.data.events.forEach(function(incoming) {
                var index = findEventIndex(incoming.id);
                if (index === -1) {
                    state.data.events.push(incoming);
                    added++;
                } else {
                    state.data.events[index] = incoming;
                    updated++;
                }
            });
            state.data.settings = parsed.data.settings;
            saveData();
            renderAll();
            var message = I18n.t('restored', { added: added, updated: updated });
            if (parsed.dropped) message += I18n.t('restoredSkipped', { n: parsed.dropped });
            showToast(message, 'success');
        });
    }).catch(handleSyncError);
}

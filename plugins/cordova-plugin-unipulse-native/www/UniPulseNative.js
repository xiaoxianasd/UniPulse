var exec = require('cordova/exec');

function invoke(action, args) {
    return new Promise(function (resolve, reject) {
        exec(resolve, reject, 'UniPulseNative', action, args || []);
    });
}

module.exports = {
    recognizeText: function (imageInput) {
        return invoke('recognizeText', [imageInput]);
    },
    processImage: function (imageInput, mode, label) {
        return invoke('processImage', [imageInput, mode || 'course', label || 'UniPulse']);
    },
    sendNotification: function (title, body, channelType) {
        return invoke('sendNotification', [title, body, channelType || 'urgent']);
    },
    scheduleNotification: function (id, title, body, triggerAtMs, channelType) {
        return invoke('scheduleNotification', [id, title, body, triggerAtMs, channelType || 'urgent']);
    },
    cancelNotification: function (id) {
        return invoke('cancelNotification', [id]);
    },
    clearMediaCache: function () {
        return invoke('clearMediaCache', []);
    },
    getDeviceDiagnostics: function () {
        return invoke('getDeviceDiagnostics', []);
    }
};

import { configChangeEmitter, configRead } from '../config.js';

const storageKey = 'yt.leanback.default::recurring_actions';
const actionKeys = [
    'startup-screen-account-selector-with-guest',
    'whos_watching_fullscreen_zero_accounts',
    'startup-screen-signed-out-welcome-back',
];
const day = 24 * 60 * 60 * 1000;
let interval;

function applyWhoIsWatching() {
    try {
        const saved = localStorage.getItem(storageKey);
        if (!saved) return false;
        const entry = JSON.parse(saved);
        const actions = entry?.data?.data;
        if (!actions || typeof actions !== 'object') return false;
        const available = actionKeys.filter(key => actions[key] && typeof actions[key] === 'object');
        if (!available.length) return false;

        const show = configRead('enableWhoIsWatchingMenu');
        const always = configRead('permanentlyEnableWhoIsWatchingMenu');
        const now = Date.now();
        const lastFired = actions[actionKeys[0]]?.lastFired;
        if (show && !always && now > lastFired && now - lastFired < 2 * 60 * 60 * 1000) return true;
        const desired = show ? (always ? now - 7 * day : now) : now + 7 * day;
        for (const key of available) actions[key].lastFired = desired;
        localStorage.setItem(storageKey, JSON.stringify(entry));
        return true;
    } catch {
        // Fresh profiles and upstream schema changes must not interrupt other features.
        return false;
    }
}

function synchronize() {
    clearInterval(interval);
    const pending = !applyWhoIsWatching();
    const repeat = configRead('enableWhoIsWatchingMenu') && configRead('permanentlyEnableWhoIsWatchingMenu');
    if (pending) {
        interval = setTimeout(() => {
            applyWhoIsWatching();
            if (repeat) interval = setInterval(applyWhoIsWatching, 60 * 1000);
        }, 1500);
    } else if (repeat) {
        interval = setInterval(applyWhoIsWatching, 60 * 1000);
    }
}

configChangeEmitter.addEventListener('configChange', ({ detail: { key } }) => {
    if (key === 'enableWhoIsWatchingMenu' || key === 'permanentlyEnableWhoIsWatchingMenu') synchronize();
});

synchronize();

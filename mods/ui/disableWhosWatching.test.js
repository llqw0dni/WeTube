import assert from 'node:assert/strict';
import test from 'node:test';

test('initializes on a fresh profile and ignores missing or invalid recurring-action data', async t => {
    const key = 'yt.leanback.default::recurring_actions';
    const localStorage = { getItem: name => localStorage[name] ?? null,
        setItem: (name, value) => { localStorage[name] = value; } };
    globalThis.window = { localStorage };
    globalThis.localStorage = localStorage;
    globalThis.CustomEvent = class { constructor(type, options) { this.type = type; this.detail = options.detail; } };
    t.mock.timers.enable({ apis: ['setTimeout'] });

    await import('./disableWhosWatching.js');
    assert.doesNotThrow(() => t.mock.timers.tick(1500));
    const { configWrite } = await import('../config.js');
    localStorage[key] = '{"data":{"data":{"startup-screen-account-selector-with-guest":{"lastFired":0}}}}';
    configWrite('enableWhoIsWatchingMenu', false);
    assert.ok(JSON.parse(localStorage[key]).data.data['startup-screen-account-selector-with-guest'].lastFired > Date.now());
    localStorage[key] = '{invalid';
    configWrite('enableWhoIsWatchingMenu', true);
    assert.doesNotThrow(() => t.mock.timers.tick(1500));
    assert.equal(localStorage[key], '{invalid');
});

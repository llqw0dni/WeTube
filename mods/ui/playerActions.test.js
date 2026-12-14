import assert from 'node:assert/strict';
import test from 'node:test';
import { filterTransportControls, patchPlayerActionMethods } from './playerActions.js';

const action = type => ({ type: 'TRANSPORT_CONTROLS_BUTTON_TYPE_' + type });
const names = rows => rows.map(row => row?.type?.replace('TRANSPORT_CONTROLS_BUTTON_TYPE_', ''));
const fixture = [action('SUPER_THANKS'), action('YOUCHAT_BUTTON'), action('SHOPPING'), action('LIKE')];

test('independent filters and playback controls use current preferences and preserve the native result', () => {
    const settings = { enablePatchingVideoPlayer: true, enableSpeedControlsButton: true };
    const nativeSettings = [action('PLAYBACK_SETTINGS')];
    const nativePrevious = {};
    const instance = {
        engagement: () => fixture,
        settings: () => nativeSettings,
        previous: () => nativePrevious,
    };
    patchPlayerActionMethods(instance, {
        engagement: 'engagement', settings: 'settings', previous: 'previous', next: 'missing',
    }, key => settings[key], key => key);

    assert.deepEqual(names(instance.engagement()), ['LIKE', 'SPEED']);
    settings.enableAIAskButton = true;
    assert.deepEqual(names(instance.engagement()), ['YOUCHAT_BUTTON', 'LIKE', 'SPEED']);
    settings.enableAIAskButton = false;
    settings.enableSuperThanksButton = true;
    assert.deepEqual(names(instance.engagement()), ['SUPER_THANKS', 'SHOPPING', 'LIKE', 'SPEED']);
    settings.enableSuperThanksButton = false;
    settings.enableMPButton = true;
    settings.enablePreviousNextButtons = true;
    assert.deepEqual(names(instance.settings()), ['PIP', 'PLAYBACK_SETTINGS']);
    assert.equal(instance.previous(), 'previous');
    assert.deepEqual(names(nativeSettings), ['PLAYBACK_SETTINGS']);
    settings.enablePatchingVideoPlayer = false;
    assert.equal(instance.engagement(), fixture);
    assert.equal(instance.settings(), nativeSettings);
    assert.equal(instance.previous(), nativePrevious);
});

test('filters native response action groups without touching unrelated data', () => {
    const controls = { engagementActions: fixture, promotedActions: fixture, otherActions: fixture };
    const response = { transportControls: { transportControlsRenderer: controls } };
    filterTransportControls(response, key => key === 'enablePatchingVideoPlayer');
    assert.deepEqual(names(controls.engagementActions), ['LIKE']);
    assert.deepEqual(names(controls.promotedActions), ['LIKE']);
    assert.equal(controls.otherActions, fixture);
    assert.deepEqual(names(fixture), ['SUPER_THANKS', 'YOUCHAT_BUTTON', 'SHOPPING', 'LIKE']);
});

test('unknown or missing upstream methods do not break player construction', () => {
    const instance = { engagement: () => null, settings: () => [] };
    patchPlayerActionMethods(instance, { engagement: 'engagement', settings: 'settings' }, () => true, () => {
        throw new Error('render should not be called');
    });
    assert.equal(instance.engagement(), null);
    assert.deepEqual(instance.settings(), []);
});

import assert from 'node:assert/strict';
import test from 'node:test';

const configKey = 'ytaf-configuration';
const channelId = 'UC' + 'a'.repeat(22);
const initial = {
    enableDeArrow: false,
    disableAutomaticDubbing: true,
    preferredVideoQuality: '1080p',
    blockedChannels: [{ id: channelId, name: 'Example channel' }],
    sidebarContentsOrder: ['FEtopics', { browseId: channelId, title: 'Pinned', avatar: 'https://example.test/secret' }],
    captionStyleSettings: { color: '#ffffff', fontSizeIncrement: 1 },
    captionRawKeyBackups: { token: 'private' },
    dontCheckUpdateUntil: 123,
    cookie: 'private',
    sponsorBlockManualDefaultsMigrated: true,
};

test('exports portable preferences and restores them in a fresh storage profile', async () => {
    globalThis.window = { localStorage: { [configKey]: JSON.stringify(initial) } };
    const source = await import('./config.js?backup-source');
    const json = source.exportSettingsBackup();
    const settings = source.previewSettingsBackup(json);
    assert.deepEqual(settings.blockedChannels, initial.blockedChannels);
    assert.deepEqual(settings.sidebarContentsOrder, ['FEtopics', { browseId: channelId, title: 'Pinned' }]);
    assert.deepEqual(settings.captionStyleSettings, initial.captionStyleSettings);
    assert.equal(settings.preferredVideoQuality, '1080p');
    assert.doesNotMatch(json, /private|secret|dontCheckUpdateUntil|sponsorBlockManualDefaultsMigrated/);

    globalThis.window = { localStorage: {} };
    const target = await import('./config.js?backup-target');
    let duringEvent;
    target.configChangeEmitter.addEventListener('configChange', () => {
        duringEvent = JSON.parse(window.localStorage[configKey]);
    });
    target.restoreSettingsBackup(json);
    assert.equal(target.configRead('enableDeArrow'), false);
    assert.equal(target.configRead('disableAutomaticDubbing'), true);
    assert.deepEqual(duringEvent.blockedChannels, initial.blockedChannels);
    const reloaded = await import('./config.js?backup-reloaded');
    assert.deepEqual(reloaded.previewSettingsBackup(reloaded.exportSettingsBackup()), settings);
});

test('rejects invalid imports before modifying preferences', async () => {
    const original = JSON.stringify(initial);
    globalThis.window = { localStorage: { [configKey]: original } };
    const config = await import('./config.js?backup-invalid');
    const backup = (settings, version = 1) => JSON.stringify({ format: 'wetube-settings', version, settings });

    for (const candidate of [
        backup({ enableDeArrow: false }, 99),
        backup({ enableDeArrow: 'false' }),
        backup({ blockedChannels: [{ id: 'invalid' }] }),
        backup({ launchToOnStartup: '{"urlEndpoint":{"url":"https://example.test"}}' }),
        backup({ cookie: 'private' }),
        'x'.repeat(300000),
    ]) assert.throws(() => config.restoreSettingsBackup(candidate));

    const partial = backup({ enableDeArrow: true });
    assert.equal(config.previewSettingsBackup(partial).enableDeArrow, true);
    assert.equal(window.localStorage[configKey], original);

    Object.defineProperty(window.localStorage, configKey, { writable: false });
    assert.throws(() => config.restoreSettingsBackup(partial));
    assert.equal(config.configRead('enableDeArrow'), false);
});

test('legacy codec choice uses the same portable preference as the player menu', async () => {
    globalThis.window = { localStorage: { [configKey]: JSON.stringify({
        preferredVideoCodec: 'av01', sponsorBlockManualDefaultsMigrated: true,
    }) } };
    const source = await import('./config.js?codec-migration');
    assert.equal(source.configRead('videoPreferredCodec'), 'av01');
    const backup = source.exportSettingsBackup();
    assert.equal(source.previewSettingsBackup(backup).videoPreferredCodec, 'av01');
    assert.equal(Object.hasOwn(source.previewSettingsBackup(backup), 'preferredVideoCodec'), false);
});

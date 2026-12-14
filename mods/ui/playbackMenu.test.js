import assert from 'node:assert/strict';
import test from 'node:test';
import { supportsNativePip, updatePlaybackMenu } from './playbackMenu.js';

const row = (title, icon, commands) => ({
    compactLinkRenderer: {
        title: { simpleText: title.title }, icon: { iconType: icon.icon },
        serviceEndpoint: { commandExecutorCommand: { commands } }
    }
});
const dependencies = { buttonItem: row, translate: key => key, supportsPip: true };
const speed = {
    compactLinkRenderer: {
        title: { simpleText: 'Speed' }, icon: { iconType: 'SLOW_MOTION_VIDEO' },
        serviceEndpoint: { nativeSpeed: true }
    }
};
function fixture(items) {
    const list = { items };
    const action = { popup: { overlaySectionRenderer: { overlay: { overlayTwoPanelRenderer: {
        actionPanel: { overlayPanelRenderer: { content: { overlayPanelItemListRenderer: list } } }
    } } } } };
    return { list, action };
}
const names = list => list.items.map(item => item.compactLinkRenderer.title.simpleText);

test('current playback menu honors both preferences without altering the native speed action', () => {
    const quality = row({ title: 'Quality' }, { icon: 'HD' }, []);
    const { action, list } = fixture([quality, speed]);
    const settings = { enablePatchingVideoPlayer: true, enableSpeedControlsButton: true, enableMPButton: true };
    const update = () => updatePlaybackMenu(action, key => settings[key], dependencies);
    update();
    assert.equal(list.items[0], quality);
    assert.equal(list.items[1].compactLinkRenderer.serviceEndpoint.signalAction.customAction.action, 'TT_SPEED_SETTINGS_SHOW');
    assert.deepEqual(speed.compactLinkRenderer.serviceEndpoint, { nativeSpeed: true });
    assert.ok(names(list).includes('player.miniPlayer'));
    update();
    assert.equal(names(list).filter(name => name === 'player.miniPlayer').length, 1);
    assert.equal(names(list).filter(name => name === 'player.pictureInPicture').length, 1);
    settings.enableSpeedControlsButton = false;
    settings.enableMPButton = false;
    update();
    assert.ok(list.items.includes(speed));
    assert.ok(!names(list).includes('player.miniPlayer'));
    assert.ok(names(list).includes('player.pictureInPicture'));
});

test('PiP preference avoids duplicate rows and falls back on devices without platform PiP', () => {
    const { action, list } = fixture([]);
    const read = () => true;
    updatePlaybackMenu(action, read, dependencies);
    assert.equal(names(list).filter(name => name === 'player.pictureInPicture').length, 1);
    assert.ok(!names(list).includes('player.miniPlayer'));
    assert.ok(names(list).includes('player.playbackSpeed.button'));
    updatePlaybackMenu(action, read, { ...dependencies, supportsPip: false });
    assert.ok(names(list).includes('player.miniPlayer'));
    assert.ok(!names(list).includes('player.pictureInPicture'));
    assert.doesNotThrow(() => updatePlaybackMenu({}, read, dependencies));
});

test('native PiP requires the runtime to report support', () => {
    assert.equal(supportsNativePip({}), false);
    assert.equal(supportsNativePip({ HasSystemFeature: () => false }), false);
    assert.equal(supportsNativePip({
        HasSystemFeature: feature => feature === 'android.software.picture_in_picture'
    }), true);
});

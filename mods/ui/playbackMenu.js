const speedIcons = new Set(['SLOW_MOTION_VIDEO', 'SPEEDOMETER']);
const originalRows = new WeakMap();
const injectedRows = new WeakSet();

export function supportsNativePip(bridge = globalThis.window?.h5vcc?.tizentube) {
    return !!bridge?.HasSystemFeature?.('android.software.picture_in_picture');
}

export function updatePlaybackMenu(action, read, { buttonItem, translate, supportsPip }) {
    const list = action?.popup?.overlaySectionRenderer?.overlay?.overlayTwoPanelRenderer?.actionPanel
        ?.overlayPanelRenderer?.content?.overlayPanelItemListRenderer;
    if (!Array.isArray(list?.items)) return;

    const enabled = read('enablePatchingVideoPlayer');
    const customSpeed = enabled && read('enableSpeedControlsButton');
    const shortcut = enabled && read('enableMPButton');
    const preferPip = shortcut && supportsPip && read('enableSwapMPWithPIP');
    const items = list.items.filter(item => !injectedRows.has(item)).map(item => originalRows.get(item) || item);
    const title = item => item?.compactLinkRenderer?.title?.simpleText;
    const contains = key => items.some(item => title(item) === translate(key));
    const speedIndex = items.findIndex(item => speedIcons.has(item?.compactLinkRenderer?.icon?.iconType));
    const add = (index, key, icon, name, close = false) => {
        if (contains(key)) return;
        const commands = [{ customAction: { action: name } }];
        if (close) commands.push({ signalAction: { signal: 'POPUP_BACK' } });
        const row = buttonItem({ title: translate(key) }, { icon }, commands);
        injectedRows.add(row);
        items.splice(index, 0, row);
    };

    if (customSpeed && speedIndex >= 0) {
        const original = items[speedIndex];
        const replacement = {
            ...original,
            compactLinkRenderer: {
                ...original.compactLinkRenderer,
                subtitle: { simpleText: translate('player.withWeTube') },
                serviceEndpoint: { signalAction: { customAction: { action: 'TT_SPEED_SETTINGS_SHOW' } } }
            }
        };
        originalRows.set(replacement, original);
        items[speedIndex] = replacement;
    } else if (customSpeed) {
        add(items.length, 'player.playbackSpeed.button', 'SPEEDOMETER', 'TT_SPEED_SETTINGS_SHOW');
    }

    if (shortcut && !preferPip) add(2, 'player.miniPlayer', 'CLEAR_COOKIES', 'ENTER_MP');
    if (supportsPip) add(preferPip ? 2 : 3, 'player.pictureInPicture', 'TV', 'ENTER_PIP', true);
    add(shortcut ? 3 : 2, 'player.share.button', 'OPEN_IN_NEW', 'SHARE');
    add(shortcut ? 3 : 2, 'player.screenOff', 'EYE_OFF', 'SCREEN_OFF');
    list.items = items;
}

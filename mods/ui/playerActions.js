const types = {
    settings: 'TRANSPORT_CONTROLS_BUTTON_TYPE_PLAYBACK_SETTINGS',
    speed: 'TRANSPORT_CONTROLS_BUTTON_TYPE_SPEED',
    miniPlayer: 'TRANSPORT_CONTROLS_BUTTON_TYPE_PIP',
    superThanks: 'TRANSPORT_CONTROLS_BUTTON_TYPE_SUPER_THANKS',
    shopping: 'TRANSPORT_CONTROLS_BUTTON_TYPE_SHOPPING',
    askAi: 'TRANSPORT_CONTROLS_BUTTON_TYPE_YOUCHAT_BUTTON',
};

export function filterPlayerActions(actions, read) {
    if (!Array.isArray(actions) || !read('enablePatchingVideoPlayer')) return actions;
    const showThanks = read('enableSuperThanksButton');
    const showAsk = read('enableAIAskButton');
    if (showThanks && showAsk) return actions;
    return actions.filter(item => {
        const type = item?.type;
        return (showThanks || (type !== types.superThanks && type !== types.shopping)) &&
            (showAsk || type !== types.askAi);
    });
}

export function filterTransportControls(response, read) {
    const controls = response?.transportControls?.transportControlsRenderer;
    if (!controls) return;
    for (const key of ['engagementActions', 'promotedActions']) {
        if (Array.isArray(controls[key])) controls[key] = filterPlayerActions(controls[key], read);
    }
}

export function patchPlayerActionMethods(instance, roles, read, render) {
    function wrap(key, transform) {
        const original = instance[key];
        if (typeof original !== 'function') return;
        instance[key] = function (...args) {
            return transform(original.apply(this, args));
        };
    }

    wrap(roles.settings, actions => {
        if (!Array.isArray(actions) || !read('enablePatchingVideoPlayer')) return actions;
        if (!read('enableMPButton') || actions.some(item => item?.type === types.miniPlayer)) return actions;
        const index = actions.findIndex(item => item?.type === types.settings);
        if (index < 0) return actions;
        const next = actions.slice();
        next.splice(index, 0, { type: types.miniPlayer, button: { buttonRenderer: render('miniPlayer') } });
        return next;
    });

    wrap(roles.engagement, actions => {
        const filtered = filterPlayerActions(actions, read);
        if (!Array.isArray(filtered) || !read('enablePatchingVideoPlayer') ||
            !read('enableSpeedControlsButton') || filtered.some(item => item?.type === types.speed)) return filtered;
        return [...filtered, { type: types.speed, button: { buttonRenderer: render('speed') } }];
    });

    for (const role of ['previous', 'next']) {
        const key = roles[role];
        const original = instance[key];
        if (typeof original !== 'function') continue;
        instance[key] = function (...args) {
            if (read('enablePatchingVideoPlayer') && read('enablePreviousNextButtons')) return render(role);
            return original.apply(this, args);
        };
    }
}

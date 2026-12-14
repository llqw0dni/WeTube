const types = {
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

    wrap(roles.engagement, actions => filterPlayerActions(actions, read));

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

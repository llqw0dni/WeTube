import { extractAssignedFunctions } from '../utils/ASTParser.js';
import { configRead } from '../config.js';
import { ButtonRenderer } from './ytUI.js';
import { patchPlayerActionMethods } from './playerActions.js';
import { t } from 'i18next';

function actionRoles(source) {
    let functions;
    try {
        functions = extractAssignedFunctions(source);
    } catch {
        return {};
    }
    const method = predicate => {
        const assignment = functions.find(item => /^[\w$]+\.[\w$]+$/.test(item.left) && predicate(item.rhs));
        return assignment?.left.split('.')[1];
    };
    return {
        settings: method(rhs => rhs.includes('TRANSPORT_CONTROLS_BUTTON_TYPE_PLAYBACK_SETTINGS')),
        engagement: method(rhs => rhs.includes('engagementActions')),
        previous: method(rhs => rhs.includes('skipNextButton') && rhs.includes('skipPreviousButton') &&
            rhs.indexOf('skipNextButton') < rhs.indexOf('skipPreviousButton')),
        next: method(rhs => rhs.includes('skipNextButton') && rhs.includes('skipPreviousButton') &&
            rhs.indexOf('skipPreviousButton') < rhs.indexOf('skipNextButton')),
    };
}

function render(role) {
    if (role === 'miniPlayer') {
        const pip = configRead('enableSwapMPWithPIP');
        return ButtonRenderer(false, t(pip ? 'player.pictureInPicture' : 'player.miniPlayer'), 'CLEAR_COOKIES',
            { customAction: { action: pip ? 'ENTER_PIP' : 'ENTER_MP' } });
    }
    if (role === 'speed') {
        return ButtonRenderer(false, t('player.playbackSpeed.button'), 'SPEEDOMETER',
            { customAction: { action: 'TT_SPEED_SETTINGS_SHOW' } });
    }
    const previous = role === 'previous';
    return ButtonRenderer(false, t(previous ? 'player.previous' : 'player.next'),
        previous ? 'SKIP_PREVIOUS' : 'SKIP_NEXT',
        { signalAction: { signal: previous ? 'PLAYER_PLAY_PREVIOUS' : 'PLAYER_PLAY_NEXT' } });
}

function install() {
    const app = window._yttv;
    for (const key of Object.keys(app || {})) {
        const original = app[key];
        if (typeof original !== 'function') continue;
        const source = Function.prototype.toString.call(original);
        if (!source.includes('TRANSPORT_CONTROLS_BUTTON_TYPE_FEATURED_ACTION')) continue;
        const roles = actionRoles(source);
        if (!roles.engagement && !roles.settings) continue;
        app[key] = new Proxy(original, {
            construct(target, args, newTarget) {
                const instance = Reflect.construct(target, args, newTarget);
                patchPlayerActionMethods(instance, roles, configRead, render);
                return instance;
            }
        });
        return;
    }
    setTimeout(install, 250);
}

install();

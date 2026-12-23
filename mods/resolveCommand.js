import { finishBackupRestore, pickBackupFile, showBackupSettings } from './ui/backupSettings.js';
import { configWrite, configRead } from './config.js';
import { enablePip } from './features/pictureInPicture.js';
import modernUI, { optionShow, showSupportWeTube, showBlockedChannels } from './ui/settings.js';
import { speedSettings } from './ui/speedUI.js';
import { supportsNativePip, updatePlaybackMenu } from './ui/playbackMenu.js';
import { showToast, buttonItem, showModal, QrCodeRenderer, overlayPanelItemListRenderer, overlayMessageRenderer } from './ui/ytUI.js';
import checkForUpdates from './features/updater.js';
import { t } from 'i18next';
import { isChannelId, rememberOwner } from './features/channelBlocking.js';
import { getVideoOwner, requestNextAndNavigateChannel, findFeedbackToken, getFeedbackPanelAction, sendFeedbackToken } from './utils/innerTubeCalls.js';
import qrcode from 'qrcode-npm';
import showGuideSettings from './ui/sidebarModification.js';

export default function resolveCommand(cmd, _) {
    // resolveCommand function is pretty OP, it can do from opening modals, changing client settings and way more.
    // Because the client might change, we should find it first.

    for (const key in window._yttv) {
        if (window._yttv[key] && window._yttv[key].instance && window._yttv[key].instance.resolveCommand) {
            return window._yttv[key].instance.resolveCommand(cmd, _);
        }
    }
}

export function findFunction(funcName) {
    for (const key in window._yttv) {
        if (window._yttv[key] && window._yttv[key][funcName] && typeof window._yttv[key][funcName] === 'function') {
            return window._yttv[key][funcName];
        }
    }
}

// Patch resolveCommand to be able to change WeTube settings

export function patchResolveCommand() {
    for (const key in window._yttv) {
        if (window._yttv[key] && window._yttv[key].instance && window._yttv[key].instance.resolveCommand) {

            const ogResolve = window._yttv[key].instance.resolveCommand;
            window._yttv[key].instance.resolveCommand = function (cmd, _) {
                if (cmd.setClientSettingEndpoint) {
                    // Command to change client settings. Use WeTube configuration to change settings.
                    for (const settings of cmd.setClientSettingEndpoint.settingDatas) {
                        if (!settings.clientSettingEnum.item.includes('_')) {
                            for (const setting of cmd.setClientSettingEndpoint.settingDatas) {
                                const valName = Object.keys(setting).find(key => key.includes('Value'));
                                const value = valName === 'intValue' ? Number(setting[valName]) : setting[valName];
                                if (valName === 'arrayValue') {
                                    const arr = configRead(setting.clientSettingEnum.item);
                                    if (arr.includes(value)) {
                                        arr.splice(arr.indexOf(value), 1);
                                    } else {
                                        arr.push(value);
                                    }
                                    configWrite(setting.clientSettingEnum.item, arr);
                                } else configWrite(setting.clientSettingEnum.item, value);
                            }
                        } else if (settings.clientSettingEnum.item === 'I18N_LANGUAGE') {
                            const lang = settings.stringValue;
                            const date = new Date();
                            date.setFullYear(date.getFullYear() + 10);
                            document.cookie = `PREF=hl=${lang}; expires=${date.toUTCString()};`;
                            resolveCommand({
                                signalAction: {
                                    signal: 'RELOAD_PAGE'
                                }
                            });
                            return true;
                        }
                    }
                } else if (cmd.customAction) {
                    customAction(cmd.customAction.action, cmd.customAction.parameters);
                    return true;
                } else if (cmd?.signalAction?.customAction) {
                    customAction(cmd.signalAction.customAction.action, cmd.signalAction.customAction.parameters);
                    return true;
                } else if (cmd?.showEngagementPanelEndpoint?.customAction) {
                    customAction(cmd.showEngagementPanelEndpoint.customAction.action, cmd.showEngagementPanelEndpoint.customAction.parameters);
                    return true;
                } else if (cmd?.playlistEditEndpoint?.customAction) {
                    customAction(cmd.playlistEditEndpoint.customAction.action, cmd.playlistEditEndpoint.customAction.parameters);
                    return true;
                } else if (cmd?.openPopupAction?.uniqueId === 'playback-settings') {
                    updatePlaybackMenu(cmd.openPopupAction, configRead, {
                        buttonItem,
                        translate: t,
                        supportsPip: supportsNativePip()
                    });
                } else if (cmd?.watchEndpoint?.videoId) {
                    window.isPipPlaying = false;
                    const ytlrPlayerContainer = document.querySelector('ytlr-player-container');
                    ytlrPlayerContainer.style.removeProperty('z-index');
                }

                if (cmd.customAction) return window._yttv[key].instance.resolveCommand(cmd, _);

                if (cmd.commandExecutorCommand && cmd.commandExecutorCommand.commands) {
                    for (const command of cmd.commandExecutorCommand.commands) {
                        if (command.customAction) {
                            customAction(command.customAction.action, command.customAction.parameters);
                        } else if (command.signalAction?.customAction) {
                            customAction(command.signalAction.customAction.action, command.signalAction.customAction.parameters);
                        } else if (command.showEngagementPanelEndpoint?.customAction) {
                            customAction(command.showEngagementPanelEndpoint.customAction.action, command.showEngagementPanelEndpoint.customAction.parameters);
                        } else if (command.playlistEditEndpoint?.customAction) {
                            customAction(command.playlistEditEndpoint.customAction.action, command.playlistEditEndpoint.customAction.parameters);
                        } else {
                            window._yttv[key].instance.resolveCommand(command, _);
                        }
                    }
                    return true;
                }

                if (cmd?.requestAccountSelectorCommand
                    && cmd.requestAccountSelectorCommand?.identityActionContext?.eventTrigger === 'ACCOUNT_EVENT_TRIGGER_ON_EXIT') {
                    if (!configRead('enableWhosWatchingMenuOnAppExit')) {
                        ogResolve.call(this, {
                            signalAction: {
                                signal: 'EXIT_APP'
                            }
                        });
                        return false;
                    }
                }

                return ogResolve.call(this, cmd, _);
            }
        }
    }
}

function customAction(action, parameters) {
    switch (action) {
        case 'SETTINGS_UPDATE':
            modernUI(true, parameters);
            break;
        case 'OPTIONS_SHOW':
            optionShow(parameters, parameters.update);
            break;
        case 'SKIP':
            const kE = document.createEvent('Event');
            kE.initEvent('keydown', true, true);
            kE.keyCode = 27;
            kE.which = 27;
            document.dispatchEvent(kE);

            document.querySelector('video').currentTime = parameters.time;
            break;
        case 'SUPPORT_WETUBE_SHOW':
            showSupportWeTube();
            break;
        case 'TT_SETTINGS_SHOW':
            modernUI();
            break;
        case 'TT_SPEED_SETTINGS_SHOW':
            speedSettings();
            break;
        case 'UPDATE_REMIND_LATER':
            configWrite('dontCheckUpdateUntil', parameters);
            break;
        case 'UPDATE_DOWNLOAD':
            if (window.h5vcc.tizentube.InstallAppFromURL(parameters)) {
                showToast(t('settings.options.updater.downloading.title'), t('settings.options.updater.downloading.subtitle'));
            } else {
                showToast(t('settings.options.updater.checkFailed.title'), t('settings.options.updater.checkFailed.subtitle'));
            }
            break;
        case 'SET_PLAYER_SPEED':
            const speed = Number(parameters);
            document.querySelector('video').playbackRate = speed;
            break;
        case 'ENTER_MP':
            enablePip();
            break;
        case 'ENTER_PIP':
            window.h5vcc.tizentube.EnterPIP();
            break;
        case 'SHOW_TOAST':
            showToast('WeTube', parameters);
            break;
        case 'ADD_TO_QUEUE':
            window.queuedVideos.videos.push(parameters);
            showToast('WeTube', t('toasts.videoAddedToQueue'));
            break;
        case 'CLEAR_QUEUE':
            window.queuedVideos.videos = [];
            showToast('WeTube', t('toasts.videoQueueCleared'));
            break;
        case 'CHECK_FOR_UPDATES':
            checkForUpdates(true);
            break;
        case 'BLOCK_CHANNEL':
            Promise.resolve(parameters.owner || getVideoOwner(parameters.watchEndpoint))
                .then(owner => {
                    if (!isChannelId(owner?.id)) throw new Error('YouTube did not identify this channel');
                    rememberOwner(parameters.watchEndpoint?.videoId, owner);
                    const blocked = configRead('blockedChannels');
                    if (!blocked.some(channel => channel.id === owner.id)) {
                        configWrite('blockedChannels', [...blocked, { id: owner.id, name: owner.name }]);
                    }
                    resolveCommand({ signalAction: { signal: 'POPUP_BACK' } });
                    resolveCommand({ signalAction: { signal: 'SOFT_RELOAD_PAGE' } });
                    showToast('WeTube', t('toasts.channelBlocked', { channel: owner.name || owner.id }));
                })
                .catch(() => showToast('WeTube', t('toasts.channelBlockFailed')));
            break;
        case 'SHOW_WETUBE_BACKUP':
            showBackupSettings();
            break;
        case 'EXPORT_WETUBE_DOWNLOADS':
            pickBackupFile('exportDownloads');
            break;
        case 'EXPORT_WETUBE_SETTINGS':
            pickBackupFile('export');
            break;
        case 'LIST_WETUBE_DOWNLOADS':
            pickBackupFile('listDownloads');
            break;
        case 'IMPORT_WETUBE_DOWNLOADS':
            pickBackupFile('importDownloads', parameters.filename);
            break;
        case 'IMPORT_WETUBE_FILE_MANAGER':
            pickBackupFile('importFileManager');
            break;
        case 'IMPORT_WETUBE_SETTINGS':
            pickBackupFile('import');
            break;
        case 'CONFIRM_WETUBE_RESTORE':
        case 'CANCEL_WETUBE_RESTORE':
            finishBackupRestore(action === 'CONFIRM_WETUBE_RESTORE');
            break;
        case 'SHOW_BLOCKED_CHANNELS':
            showBlockedChannels();
            break;
        case 'UNBLOCK_CHANNEL':
            configWrite('blockedChannels', configRead('blockedChannels').filter(channel => channel.id !== parameters));
            showBlockedChannels(true);
            break;
        case 'GO_TO_CHANNEL':
            requestNextAndNavigateChannel(parameters);
            break;
        case 'NOT_INTERESTED':
            markFeedback(parameters, 'videoMenu.notInterested', true);
            break;
        case 'DONT_RECOMMEND_CHANNEL':
            markFeedback(parameters, 'videoMenu.dontRecommendChannel', false);
            break;
        case 'FEEDBACK_REASON':
            sendFeedbackToken(parameters.token)
                .then(() => {
                    resolveCommand({
                        signalAction: {
                            signal: 'POPUP_BACK'
                        }
                    });
                    showToast('WeTube', t('toasts.feedbackSent'));
                })
                .catch(err => console.error('WeTube: failed to send feedback:', err));
            break;
        case 'SHARE':
            const videoPlayer = document.querySelector('.html5-video-player');
            const videoData = videoPlayer.getVideoData();
            const videoId = videoData.video_id;
            const shareUrl = `https://www.youtube.com/watch?v=${videoId}`;

            const qr = qrcode.qrcode(6, 'H');
            qr.addData(shareUrl);
            qr.make();

            const qrDataImgTag = qr.createImgTag(8, 8);
            const qrDataUrl = qrDataImgTag.match(/src="([^"]+)"/)[1];

            showModal({
                title: t('player.share.title'),
            }, overlayPanelItemListRenderer([
                overlayMessageRenderer(t('player.share.qrCodeScanMessage')),
                QrCodeRenderer(qrDataUrl)
            ]), 'tt-share-modal');
            break;
        case 'SHOW_GUIDE_BUTTONS':
            showGuideSettings('SHOW_GUIDE_BUTTONS', parameters);
            break;
        case 'RELOAD_GUIDE_OPTIONS':
            showGuideSettings(parameters.settingType, true);
            break;
        case 'MOVE_GUIDE_BUTTON':
            showGuideSettings('MOVE_GUIDE_BUTTON', parameters);
            break;
        case 'SHOW_GUIDE_SETTINGS':
            showGuideSettings(parameters);
            break;
        case 'ADD_OR_REMOVE_CHANNEL_TO_SIDEBAR':
            if (!parameters?.browseId || !parameters.title) break;
            const sortedSidebarContents = configRead('sidebarContentsOrder');

            if (sortedSidebarContents.find(item => item?.browseId === parameters.browseId)) {
                sortedSidebarContents.splice(sortedSidebarContents.findIndex(item => item?.browseId === parameters.browseId), 1);
            } else {
                sortedSidebarContents.push({
                    browseId: parameters.browseId,
                    title: parameters.title,
                    avatar: parameters.avatar,
                });
            }
            configWrite('sidebarContentsOrder', sortedSidebarContents);
            showToast(t('toasts.sidebarContentsUpdated.title'), t('toasts.sidebarContentsUpdated.subtitle'));
            break;
        case 'SCREEN_OFF':
            for (const child of document.body.children) {
                if (child.tagName.toLowerCase() === 'script' || child.tagName.toLowerCase() === 'svg') continue;
                child.style.setProperty('display', 'none', 'important');
            }
            window.screenTurnedOffAt = Date.now();
            break;
    }
}

async function markFeedback(parameters, label, showReasons) {
    try {
        const command = await getFeedbackPanelAction(parameters.panelId, parameters.params,
            [t(label), t(label, { lng: 'en' })]);
        if (!command) {
            showToast('WeTube', t('toasts.feedbackUnavailable'));
            return;
        }
        // The channel action can be a native confirmation popup with no token
        // in the parent row. Let YouTube execute its action and confirmation.
        if (!showReasons) {
            resolveCommand({ signalAction: { signal: 'POPUP_BACK' } });
            resolveCommand(command);
            return;
        }
        const token = findFeedbackToken(command);
        if (!token) {
            resolveCommand({ signalAction: { signal: 'POPUP_BACK' } });
            resolveCommand(command);
            return;
        }
        const response = await sendFeedbackToken(token);

        const dismissal = response?.feedbackResponses?.[0]?.followUpDialog?.dismissalFollowUpRenderer;
        const reasons = dismissal?.reasons;
        if (!Array.isArray(reasons) || !reasons.length) return;

        const buttons = reasons.map((reason) => buttonItem(
            { title: extractText(reason.title) },
            null,
            [
                {
                    signalAction: {
                        signal: 'POPUP_BACK'
                    }
                },
                {
                    customAction: {
                        action: 'FEEDBACK_REASON',
                        parameters: { token: reason.token }
                    }
                }
            ]
        ));
        showModal(extractText(dismissal.dismissalReasonsPrompt), overlayPanelItemListRenderer(buttons), 'tt-feedback-reasons');
    } catch (err) {
        console.error('WeTube: failed to mark feedback:', err);
        showToast('WeTube', t('toasts.feedbackUnavailable'));
    }
}

function extractText(text) {
    if (!text) return '';
    if (text.simpleText) return text.simpleText;
    if (text.content) return text.content;
    if (Array.isArray(text.runs)) return text.runs.map((run) => run?.text ?? '').join('');
    return String(text);
}

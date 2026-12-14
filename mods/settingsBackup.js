export const backupFormat = 'wetube-settings';
export const backupVersion = 1;
export const backupSizeLimit = 256 * 1024;

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const oneOf = (...values) => value => values.includes(value);
const between = (min, max) => value => Number.isFinite(value) && value >= min && value <= max;
const color = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
const channelId = value => typeof value === 'string' && /^UC[\w-]{22}$/.test(value);
const browseId = value => typeof value === 'string' && /^(?:search|FE[\w-]{1,60}|VLWL|UC[\w-]{22})$/.test(value);
const label = value => typeof value === 'string' && value.length <= 256 && !/[\u0000-\u001f]/.test(value);
const list = (value, decode) => {
    if (!Array.isArray(value) || value.length > 1000) throw new Error('Invalid settings list');
    return value.map(decode);
};

function checked(value, validate) {
    if (!validate(value)) throw new Error('Invalid preference value');
    return value;
}

function startup(value) {
    if (value === null) return null;
    if (typeof value !== 'string' || value.length > 512) throw new Error('Invalid startup destination');
    const endpoint = JSON.parse(value);
    if (endpoint?.searchEndpoint?.query === '') return '{"searchEndpoint":{"query":""}}';
    const id = checked(endpoint?.browseEndpoint?.browseId, browseId);
    if (!id.startsWith('FE')) throw new Error('Invalid startup destination');
    return JSON.stringify({ browseEndpoint: { browseId: id } });
}

const captionFields = {
    background: color,
    color,
    windowColor: color,
    backgroundOpacity: between(0, 1),
    textOpacity: between(0, 1),
    windowOpacity: between(0, 1),
    fontSizeIncrement: between(-2, 6),
    fontFamily: between(0, 10),
    charEdgeStyle: between(0, 5),
};

const structured = {
    blockedChannels: value => list(value, channel => {
        if (!record(channel)) throw new Error('Invalid blocked channel');
        return { id: checked(channel.id, channelId), name: checked(channel.name ?? '', label) };
    }),
    sidebarContentsOrder: value => list(value, item => {
        if (!record(item)) return checked(item, browseId);
        return { browseId: checked(item.browseId, channelId), title: checked(item.title, label) };
    }),
    disabledSidebarContents: value => list(value, id => checked(id, browseId)),
    sponsorBlockManualSkips: value => list(value, category => checked(category, oneOf(
        'sponsor', 'intro', 'outro', 'interaction', 'selfpromo', 'preview', 'filler',
        'music_offtopic', 'exclusive_access', 'poi_highlight'
    ))),
    hideWatchedVideosPages: value => list(value, page => checked(page, oneOf(
        'search', 'home', 'music', 'gaming', 'subscriptions', 'library', 'more'
    ))),
    launchToOnStartup: startup,
    captionStyleSettings(value) {
        if (value === null) return null;
        if (!record(value)) throw new Error('Invalid caption style');
        const style = {};
        for (const [key, validate] of Object.entries(captionFields)) {
            if (Object.prototype.hasOwnProperty.call(value, key)) style[key] = checked(value[key], validate);
        }
        return Object.keys(style).length ? style : null;
    },
};

const scalar = {
    videoSpeed: between(0.05, 16),
    speedSettingsIncrement: between(0.05, 0.5),
    dimmingTimeout: between(1, 86400),
    dimmingOpacity: between(0, 1),
    hideWatchedVideosThreshold: between(0, 100),
    autoFrameRatePauseVideoFor: between(0, 10000),
    routeColor: color,
    focusContainerColor: color,
    preferredVideoQuality: oneOf('auto', '2160p', '1440p', '1080p', '720p', '480p', '360p', '240p', '144p'),
    videoPreferredCodec: oneOf('any', 'av01', 'av1', 'avc', 'avc1', 'h264', 'vp8', 'vp9', 'vp09', 'hevc', 'h265'),
};

export function portableSettings(settings, defaults, { useDefaults = false } = {}) {
    if (!record(settings)) throw new Error('Invalid settings backup');
    const result = {};
    for (const [key, fallback] of Object.entries(defaults)) {
        const validate = scalar[key] || (typeof fallback === 'boolean' ? value => typeof value === 'boolean' : null);
        const decode = structured[key] || (validate && (value => checked(value, validate)));
        if (!decode) continue;
        if (Object.prototype.hasOwnProperty.call(settings, key)) result[key] = decode(settings[key]);
        else if (useDefaults) result[key] = decode(fallback);
    }
    return result;
}

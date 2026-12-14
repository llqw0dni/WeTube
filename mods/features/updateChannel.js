const VERSION = /^(\d+\.\d+\.\d+)$/;
const BETA = /^v(\d+\.\d+\.\d+)-armv7-beta\.(\d+)$/;

function compare(a, b) {
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return a[i] - b[i];
    }
    return 0;
}

export function updateEndpoint(abi) {
    const url = 'https://api.github.com/repositories/1456693650/releases';
    if (abi === 'arm64-v8a') return url + '/latest';
    if (abi === 'armeabi-v7a') return url + '?per_page=30';
}

export function selectUpdate(releases, abi, installed) {
    if (!VERSION.test(installed) || !updateEndpoint(abi)) return null;
    const stable = abi === 'arm64-v8a';
    const current = installed.split('.').map(Number);
    const assetName = stable ? 'WeTube-arm64.apk' : 'WeTube-armv7.apk';
    const candidates = Array.isArray(releases) ? releases : [releases];
    let best;
    for (const release of candidates) {
        if (!release || release.draft || release.prerelease !== !stable || typeof release.tag_name !== 'string') continue;
        const match = stable ? /^v(\d+\.\d+\.\d+)$/.exec(release.tag_name) : BETA.exec(release.tag_name);
        if (!match) continue;
        const version = match[1].split('.').map(Number);
        const beta = Number(match[2] || 0);
        // APK versionCode only changes with the base version.
        if (compare(version, current) <= 0) continue;
        const expected = 'https://github.com/llqw0dni/WeTube/releases/download/' + release.tag_name + '/' + assetName;
        if (!Array.isArray(release.assets) || !release.assets.some(asset =>
            asset?.name === assetName && asset.browser_download_url === expected)) continue;
        const rank = [...version, beta];
        if (!best || compare(rank, best.rank) > 0) {
            best = { rank, release, version: stable ? match[1] : release.tag_name.slice(1), downloadUrl: expected };
        }
    }
    return best || null;
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { selectUpdate, updateEndpoint } from './updateChannel.js';

const makeRelease = (tag_name, abi, prerelease) => {
    const name = `WeTube-${abi}.apk`;
    return { tag_name, prerelease, assets: [{ name,
        browser_download_url: `https://github.com/llqw0dni/WeTube/releases/download/${tag_name}/${name}` }] };
};

test('stable and beta never resolve the other ABI or channel', () => {
    const stable = makeRelease('v2.0.15', 'arm64', false);
    const beta = makeRelease('v2.0.15-armv7-beta.1', 'armv7', true);
    assert.equal(selectUpdate([beta, stable], 'arm64-v8a', '2.0.14').release, stable);
    assert.equal(selectUpdate([stable, beta], 'armeabi-v7a', '2.0.14').release, beta);
    assert.equal(selectUpdate([stable, beta], 'armeabi-v7a', '2.0.15'), null);
    assert.equal(selectUpdate([stable, beta], 'x86_64', '2.0.14'), null);
    assert.equal(updateEndpoint(undefined), undefined);
});

test('rejects mislabeled assets, drafts and unexpected URLs', () => {
    const wrong = makeRelease('v2.0.16-armv7-beta.1', 'arm64', true);
    const wrongOrigin = makeRelease('v2.0.16-armv7-beta.1', 'armv7', true);
    wrongOrigin.assets[0].browser_download_url = 'https://example.com/WeTube-armv7.apk';
    const draft = { ...makeRelease('v2.0.16-armv7-beta.2', 'armv7', true), draft: true };
    const recent = makeRelease('v2.0.15-armv7-beta.2', 'armv7', true);
    const older = makeRelease('v2.0.15-armv7-beta.1', 'armv7', true);
    assert.equal(selectUpdate([wrong, wrongOrigin, draft, older, recent], 'armeabi-v7a', '2.0.14').release, recent);
});

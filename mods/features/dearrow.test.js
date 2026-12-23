import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.window = { localStorage: { 'ytaf-configuration': '{}' } };
const { configWrite } = await import('../config.js');
const { default: install, affectsRenderedCard, brandVideoCards, withBrandedResponses } = await import('./dearrow.js');

const tile = (id, fields = {}) => ({ tileRenderer: {
  contentId: id,
  style: 'TILE_STYLE_YTLR_DEFAULT',
  metadata: { tileMetadataRenderer: { title: { simpleText: 'Original' } } },
  ...fields
} });
const lockup = (id, contentType = 'LOCKUP_CONTENT_TYPE_VIDEO') => ({ lockupViewModel: {
  contentId: id,
  contentType,
  metadata: { lockupMetadataViewModel: { title: { content: 'Original' } } }
} });

test('brands shelf and continuation cards, skips Shorts and non-video cards, and deduplicates IDs', async () => {
  const ids = [];
  globalThis.fetch = async url => {
    ids.push(new URL(url).searchParams.get('videoID'));
    return { ok: true, json: async () => ({
      titles: [{ votes: 7, title: 'Replacement' }, { votes: 1, title: 'Other' }]
    }) };
  };
  const direct = tile('12345678901');
  const fallback = tile(undefined, { onSelectCommand: { watchEndpoint: { videoId: '12345678902' } } });
  const video = lockup('12345678901');
  const shorts = tile('12345678903', { tvhtml5TileRendererType: 'TVHTML5_TILE_RENDERER_TYPE_SHORTS' });
  const reel = tile('12345678904', { onSelectCommand: { reelWatchEndpoint: { videoId: '12345678904' } } });
  const shortLockup = lockup('12345678905', 'LOCKUP_CONTENT_TYPE_SHORT');
  const playlist = lockup('12345678906', 'LOCKUP_CONTENT_TYPE_PLAYLIST');
  const response = {
    contents: { shelfRenderer: { content: { horizontalListRenderer: { items: [direct, shorts, reel] } } } },
    continuationContents: { horizontalListContinuation: { items: [fallback, video, shortLockup, playlist, tile()] } }
  };
  assert.equal(await brandVideoCards(response), response);
  assert.deepEqual(ids, ['12345678901', '12345678902']);
  for (const card of [direct, fallback]) assert.equal(card.tileRenderer.metadata.tileMetadataRenderer.title.simpleText, 'Replacement');
  for (const card of [shorts, reel]) assert.equal(card.tileRenderer.metadata.tileMetadataRenderer.title.simpleText, 'Original');
  assert.equal(video.lockupViewModel.metadata.lockupMetadataViewModel.title.content, 'Replacement');
});

test('delivers the branded response before completion, even when lookup resolves asynchronously', async () => {
  let release;
  globalThis.fetch = () => new Promise(resolve => { release = resolve; });
  class Observable {
    constructor(subscribe) { this.subscribe = subscribe; }
  }
  const item = tile('12345678907');
  const source = new Observable(subscriber => {
    subscriber.next({ items: [item] });
    subscriber.complete();
  });
  const events = [];
  const done = new Promise((resolve, reject) => {
    withBrandedResponses(source).subscribe({
      next(response) { events.push(response.items[0].tileRenderer.metadata.tileMetadataRenderer.title.simpleText); },
      error: reject,
      complete: resolve
    });
  });
  await Promise.resolve();
  assert.deepEqual(events, []);
  release({ ok: true, json: async () => ({ titles: [{ votes: 1, title: 'Before render' }] }) });
  await done;
  assert.deepEqual(events, ['Before render']);
});

test('hooks a TV registry that exposes get but no maps API', async () => {
  const item = tile('12345678909');
  class Observable {
    constructor(subscribe) { this.subscribe = subscribe; }
  }
  const client = {
    fetch(request) {
      return new Observable(subscriber => {
        subscriber.next({ items: [item], path: request.path });
        subscriber.complete();
      });
    }
  };
  window._yttv = {
    uninitialized: { mappings: {}, get() { throw new Error('Unregistered service'); } },
    tv: { mappings: {}, get(name) { return name === 'KabukiInnerTubeClient' ? client : null; } }
  };
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ titles: [{ votes: 1, title: 'Through TV client' }] })
  });
  install();
  let received;
  const response = await new Promise((resolve, reject) => {
    client.fetch({ path: '/youtubei/v1/search' }).subscribe({
      next(value) { received = value; },
      error: reject,
      complete() { resolve(received); }
    });
  });
  assert.equal(response.items[0].tileRenderer.metadata.tileMetadataRenderer.title.simpleText, 'Through TV client');
});

test('brands modern TV lockups in the browser and honors original and locked submissions', async () => {
  const preferred = lockup('12345678910', 'LOCKUP_CONTENT_TYPE_MUSIC');
  const original = lockup('12345678911');
  const unavailable = lockup('12345678912');
  for (const card of [preferred, original, unavailable]) {
    card.lockupViewModel.contentImage = {
      thumbnailViewModel: { image: { sources: [{ url: 'https://i.ytimg.com/original.jpg' }] } }
    };
  }
  globalThis.fetch = async url => {
    const id = new URL(url).searchParams.get('videoID');
    const keep = id === original.lockupViewModel.contentId;
    return {
      ok: true,
      json: async () => ({
        titles: [
          { title: 'Untrusted', votes: -1 },
          { title: 'Replacement', original: keep, votes: 1, locked: true },
          { title: 'Other', votes: 20 }
        ],
        thumbnails: [
          { timestamp: keep ? null : 12, original: keep, votes: 1, locked: true },
          { timestamp: 30, votes: 20 }
        ]
      })
    };
  };
  globalThis.document = {};
  globalThis.Image = class {
    set src(url) {
      queueMicrotask(() => url.includes(unavailable.lockupViewModel.contentId) ? this.onerror() : this.onload());
    }
  };
  class Observable {
    constructor(subscribe) { this.subscribe = subscribe; }
  }
  try {
    await new Promise((resolve, reject) => {
      const source = new Observable(subscriber => {
        subscriber.next({ items: [preferred, original, unavailable] });
        subscriber.complete();
      });
      withBrandedResponses(source).subscribe({ next() {}, error: reject, complete: resolve });
    });
    const title = card => card.lockupViewModel.metadata.lockupMetadataViewModel.title.content;
    const thumbnail = card => card.lockupViewModel.contentImage.thumbnailViewModel.image.sources[0].url;
    assert.equal(title(preferred), 'Replacement');
    assert.match(thumbnail(preferred), /videoID=12345678910&time=12$/);
    assert.equal(title(original), 'Original');
    assert.equal(thumbnail(original), 'https://i.ytimg.com/original.jpg');
    assert.equal(title(unavailable), 'Replacement');
    assert.equal(thumbnail(unavailable), 'https://i.ytimg.com/original.jpg');
  } finally {
    delete globalThis.document;
    delete globalThis.Image;
  }
});

test('queues branding beyond 24 cards and accepts a response slower than the old deadline', async () => {
  let active = 0;
  let peak = 0;
  const items = Array.from({ length: 25 }, (_, i) => tile(String(10000000000 + i)));
  globalThis.fetch = async url => {
    peak = Math.max(peak, ++active);
    if (new URL(url).searchParams.get('videoID') === items[0].tileRenderer.contentId) {
      await new Promise(resolve => setTimeout(resolve, 1100));
    }
    active--;
    return { ok: true, json: async () => ({ titles: [{ votes: 1, title: 'Replacement' }] }) };
  };
  await brandVideoCards({ items });
  assert.ok(peak <= 12);
  for (const card of items) {
    assert.equal(card.tileRenderer.metadata.tileMetadataRenderer.title.simpleText, 'Replacement');
  }
});

test('returns original cards after a branding error and makes no requests when disabled', async () => {
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    throw new Error('offline');
  };
  const card = tile('12345678908');
  await brandVideoCards({ items: [card] });
  assert.equal(card.tileRenderer.metadata.tileMetadataRenderer.title.simpleText, 'Original');
  assert.equal(requests, 1);
  configWrite('enableDeArrow', false);
  await brandVideoCards({ items: [card] });
  assert.equal(requests, 1);
});

test('ignores unrelated playback DOM churn while detecting card insertion and recycling', () => {
  const outside = { closest: () => null };
  const existingCardChild = { closest: () => ({}) };
  const card = { matches: () => true };
  const shelf = { matches: () => false, querySelector: () => card };
  const overlay = { matches: () => false, querySelector: () => null };
  const children = (addedNodes, removedNodes = [], target = outside) =>
    ({ type: 'childList', target, addedNodes, removedNodes });
  assert.equal(affectsRenderedCard(children([overlay])), false);
  assert.equal(affectsRenderedCard(children([card])), true);
  assert.equal(affectsRenderedCard(children([shelf])), true);
  assert.equal(affectsRenderedCard(children([], [shelf])), true);
  assert.equal(affectsRenderedCard(children([overlay], [], existingCardChild)), true);
  assert.equal(affectsRenderedCard({ type: 'characterData', target: { parentElement: existingCardChild } }), true);
});

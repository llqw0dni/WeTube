import { watchLaterBrowseRequest } from '../utils/watchLaterRoute.js';
import { originalTitleFor, loadOriginalTitle } from './originalMedia.js';
import { filterBlockedChannels, resolveBlockedChannelCandidates } from './channelBlocking.js';
import { configChangeEmitter, configRead } from '../config.js';

const branding = new Map();
const noBranding = Object.freeze({});
const thumbnails = new WeakMap();
const requestTimeoutMs = 5000;
const renderTimeoutMs = 2500;
const maxConcurrentRequests = 12;
const cacheDurationMs = 15 * 60 * 1000;
const waiting = [];
let activeRequests = 0;

function startQueuedRequests() {
  while (activeRequests < maxConcurrentRequests && waiting.length) {
    const { videoId, entry, resolve } = waiting.shift();
    activeRequests++;
    fetchBranding(videoId).then(data => {
      if (data) entry.expires = Date.now() + cacheDurationMs;
      else if (branding.get(videoId) === entry) branding.delete(videoId);
      resolve(data);
    }).finally(() => {
      activeRequests--;
      startQueuedRequests();
    });
  }
}

async function fetchBranding(videoId) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timer;
  const timeout = new Promise(resolve => {
    timer = setTimeout(() => {
      controller?.abort();
      resolve(null);
    }, requestTimeoutMs);
  });
  try {
    const result = fetch(
      `https://sponsor.ajay.app/api/branding?videoID=${encodeURIComponent(videoId)}`,
      controller ? { signal: controller.signal } : undefined
    ).then(response => {
      if (response.status === 404) return noBranding;
      return response.ok ? response.json() : null;
    }).catch(() => null);
    return await Promise.race([result, timeout]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function getBranding(videoId, visible = false) {
  const cached = branding.get(videoId);
  if (cached && cached.expires > Date.now()) {
    if (visible) {
      const position = waiting.findIndex(request => request.entry === cached);
      if (position > 0) waiting.unshift(waiting.splice(position, 1)[0]);
    }
    return cached.promise;
  }
  if (branding.size >= 500) {
    for (const [id, entry] of branding) {
      if (entry.expires === Infinity) continue;
      branding.delete(id);
      break;
    }
  }
  const entry = { expires: Infinity };
  entry.promise = new Promise(resolve => {
    const request = { videoId, entry, resolve };
    if (visible) waiting.unshift(request);
    else waiting.push(request);
  });
  branding.set(videoId, entry);
  startQueuedRequests();
  return entry.promise;
}

function preferredCandidate(candidates) {
  if (!Array.isArray(candidates)) return;
  return candidates.find(candidate => candidate && (candidate.locked || candidate.votes >= 0));
}

function replacementTitle(data) {
  const submitted = preferredCandidate(data.titles);
  if (!submitted?.original && typeof submitted?.title === 'string' && submitted.title.trim()) {
    return submitted.title;
  }
}

function videoCard(item) {
  const tile = item.tileRenderer;
  const lockup = item.lockupViewModel;
  if (tile) {
    const type = tile.tvhtml5TileRendererType || tile.tvhtml5ShelfRendererType;
    const select = tile.onSelectCommand;
    const title = tile.metadata?.tileMetadataRenderer?.title;
    if (type?.includes('SHORTS') || select?.reelWatchEndpoint || select?.watchPlaylistEndpoint) return;
    if (!select?.watchEndpoint && tile.style && tile.style !== 'TILE_STYLE_YTLR_DEFAULT') return;
    if (typeof title?.simpleText !== 'string') return;
    return {
      id: tile.contentId || select?.watchEndpoint?.videoId,
      title,
      titleKey: 'simpleText',
      sourceMetadata: [tile, tile.metadata?.tileMetadataRenderer],
      image: tile.header?.tileHeaderRenderer?.thumbnail,
      imageKey: 'thumbnails'
    };
  }
  if (lockup?.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO' &&
      lockup?.contentType !== 'LOCKUP_CONTENT_TYPE_MUSIC') return;
  const title = lockup.metadata?.lockupMetadataViewModel?.title;
  if (typeof title?.content !== 'string') return;
  return {
    id: lockup.contentId || lockup.rendererContext?.commandContext?.onTap?.innertubeCommand?.watchEndpoint?.videoId,
    title,
    titleKey: 'content',
    sourceMetadata: [lockup, lockup.metadata?.lockupMetadataViewModel],
    image: lockup.contentImage?.thumbnailViewModel?.image,
    imageKey: 'sources'
  };
}

function applyTitle(card, title) {
  if (card.titleKey === 'runs') card.title.runs = [{ ...card.title.runs[0], text: title }];
  else card.title[card.titleKey] = title;
}

export async function brandVideoCards(response, playbackOnly = false) {
  if (!configRead('enableDeArrow') && !configRead('disableAutomaticTitleTranslations')) return response;
  const cards = new Map();
  const pending = [response];
  const seen = new WeakSet();
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object' || seen.has(item) || item.adSlotRenderer) continue;
    seen.add(item);
    const metadata = item.videoMetadataRenderer;
    const playbackId = response.currentVideoEndpoint?.watchEndpoint?.videoId;
    const playbackTitle = metadata?.title || item.videoDescriptionHeaderRenderer?.title;
    const playbackTitleKey = typeof playbackTitle?.simpleText === 'string' ? 'simpleText' :
      playbackTitle?.runs?.length ? 'runs' : undefined;
    const card = (playbackOnly ? undefined : videoCard(item)) || (playbackTitleKey && playbackId ? {
      id: metadata?.videoId || playbackId,
      title: playbackTitle,
      titleKey: playbackTitleKey,
      sourceMetadata: [metadata]
    } : undefined);
    if (typeof card?.id === 'string' && /^[\w-]{11}$/.test(card.id)) {
      const original = originalTitleFor(card.id, ...card.sourceMetadata);
      if (original) applyTitle(card, original);
      if (!cards.has(card.id)) cards.set(card.id, []);
      cards.get(card.id).push(card);
    }
    const children = Object.values(item);
    for (let i = children.length - 1; i >= 0; i--) {
      if (children[i] && typeof children[i] === 'object') pending.push(children[i]);
    }
  }
  let canUpdate = true;
  let timer;
  const deadline = new Promise(resolve => {
    timer = setTimeout(() => {
      canUpdate = false;
      resolve();
    }, renderTimeoutMs);
  });
  const replacements = Promise.all(Array.from(cards, async ([id, occurrences]) => {
    const data = configRead('enableDeArrow') ? await getBranding(id) : undefined;
    if (!canUpdate) return;
    const dearrowTitle = data && configRead('enableDeArrow') ? replacementTitle(data) : undefined;
    const title = dearrowTitle || originalTitleFor(id) || await loadOriginalTitle(id);
    if (!canUpdate) return;
    if (title) {
      for (const card of occurrences) applyTitle(card, title);
    }
    if (!data || !configRead('enableDeArrow') || !configRead('enableDeArrowThumbnails') || !occurrences.some(card => card.image)) return;
    const thumbnail = await loadThumbnail(id, data);
    if (!canUpdate || !thumbnail || !configRead('enableDeArrow') ||
        !configRead('enableDeArrowThumbnails')) return;
    for (const card of occurrences) {
      if (card.image) card.image[card.imageKey] = [{ url: thumbnail, width: 1280, height: 720 }];
    }
  }));
  try {
    await Promise.race([replacements, deadline]);
  } finally {
    canUpdate = false;
    clearTimeout(timer);
  }
  return response;
}

export function withBrandedResponses(source, playbackOnly = false, lookupOwners) {
  return new source.constructor(subscriber => {
    let delivery = Promise.resolve();
    return source.subscribe({
      next(response) {
        delivery = delivery.then(async () => {
          if (subscriber.closed) return;
          try {
            if (lookupOwners) await resolveBlockedChannelCandidates(response, lookupOwners);
            filterBlockedChannels(response);
            await brandVideoCards(response, playbackOnly);
          } catch (error) {
            console.warn('DeArrow could not process the TV response', error);
          }
          if (!subscriber.closed) subscriber.next(response);
        });
      },
      error(error) {
        delivery.then(() => subscriber.error(error));
      },
      complete() {
        delivery.then(() => subscriber.complete());
      }
    });
  });
}

function install(getVideoOwner) {
  let client;
  for (const registry of Object.values(window._yttv || {})) {
    if (!registry?.mappings || typeof registry.get !== 'function') continue;
    try {
      client = registry.get('KabukiInnerTubeClient');
      if (typeof client?.fetch === 'function') break;
    } catch {
      // Some registries are present before the TV client is registered.
    }
  }
  if (!client?.fetch) {
    setTimeout(() => install(getVideoOwner), 100);
    return;
  }
  const fetchResponse = client.fetch;
  client.fetch = function (request, ...rest) {
    const response = fetchResponse.call(this, watchLaterBrowseRequest(request), ...rest);
    if (request?.weTubeOwnerLookup) return response;
    const useOriginalTitles = configRead('disableAutomaticTitleTranslations');
    const paths = useOriginalTitles ? /^(?:\/youtubei\/v1\/)?(?:search|browse|next)(?:\?|$)/
      : /^(?:\/youtubei\/v1\/)?(?:search|next)(?:\?|$)/;
    const isBrowseOrSearch = /(?:^|\/)(?:browse|search)(?:\?|$)/.test(request?.path);
    const lookupOwners = isBrowseOrSearch && configRead('blockedChannels')?.length ? getVideoOwner : undefined;
    if (typeof response?.subscribe !== 'function' ||
        (!lookupOwners && ((!configRead('enableDeArrow') && !useOriginalTitles) || !paths.test(request?.path)))) {
      return response;
    }
    const playbackOnly = !useOriginalTitles && !/(?:^|\/)search(?:\?|$)/.test(request.path);
    return withBrandedResponses(response, playbackOnly, lookupOwners);
  };
}

const lockupSelector = 'yt-lockup-view-model';
const tileSelector = 'ytlr-tile-renderer';
const cardSelector = [lockupSelector, tileSelector].join(', ');

function renderedCard(card) {
  if (card.matches(tileSelector)) {
    const durationBadge = card.querySelector('ytlr-thumbnail-overlay-time-status-renderer');
    if (!durationBadge) return;
    return {
      durationBadge,
      image: card.querySelector('ytlr-tile-header-renderer ytlr-thumbnail-details'),
      title: card.querySelector('ytlr-tile-metadata-renderer yt-formatted-string')
    };
  }
  const durationBadge = card.querySelector('yt-thumbnail-badge-view-model');
  if (!durationBadge) return;
  return {
    durationBadge,
    image: card.querySelector('thumbnail image'),
    title: card.querySelector('yt-lockup-metadata-view-model > yt-core-attributed-string')
  };
}

function youtubeVideoId(background) {
  const url = background.match(/^url\(["']?(https?:\/\/[^"')]+)/)?.[1];
  if (!url) return;
  const { hostname, pathname } = new URL(url);
  if (hostname === 'i.ytimg.com' || hostname.endsWith('.ytimg.com')) {
    return pathname.match(/^\/(?:vi|vi_webp)\/([\w-]{11})\//)?.[1];
  }
}

function loadThumbnail(id, data) {
  if (!thumbnails.has(data)) {
    const submitted = preferredCandidate(data.thumbnails);
    if (submitted?.original || (!submitted && !Number.isFinite(data.randomTime))) return;
    const url = new URL('https://dearrow-thumb.ajay.app/api/v1/getThumbnail');
    url.searchParams.set('videoID', id);
    if (submitted) {
      if (!Number.isFinite(submitted.timestamp) || submitted.timestamp < 0) return;
      url.searchParams.set('time', submitted.timestamp);
    }
    thumbnails.set(data, new Promise(resolve => {
      const probe = new Image();
      const timer = setTimeout(() => resolve(null), requestTimeoutMs);
      probe.onload = () => {
        clearTimeout(timer);
        resolve(url.href);
      };
      probe.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      probe.src = url.href;
    }));
  }
  return thumbnails.get(data);
}

// Player overlays and other non-card DOM churn cannot change a renderer's branding.
export function affectsRenderedCard({ type, target, addedNodes, removedNodes }) {
  const element = type === 'characterData' ? target.parentElement : target;
  if (element?.closest?.(cardSelector)) return true;
  if (type !== 'childList') return false;
  return [...addedNodes, ...removedNodes].some(node =>
    node.matches?.(cardSelector) || node.querySelector?.(cardSelector));
}

function watchRenderedCards() {
  const visibleCards = new WeakMap();
  let scheduled = false;

  function updateCard(card) {
    const badge = 'data-wetube-no-dearrow';
    const parts = renderedCard(card);
    if (!parts?.title || !parts.image) {
      card.removeAttribute(badge);
      return;
    }
    const { image, title } = parts;
    let state = visibleCards.get(card);
    const background = image.style.backgroundImage;
    const id = youtubeVideoId(background) || (background === state?.appliedImage ? state.id : undefined);
    if (!id) {
      card.removeAttribute(badge);
      return;
    }

    if (state?.id !== id) {
      state = { id, originalImage: background, originalTitle: title.textContent };
      visibleCards.set(card, state);
    }
    if (background !== state.appliedImage) state.originalImage = background;
    if (title.textContent !== state.appliedTitle) state.originalTitle = title.textContent;
    const dearrowEnabled = configRead('enableDeArrow');
    const originalEnabled = configRead('disableAutomaticTitleTranslations');
    if (originalEnabled && (!dearrowEnabled || (state.data && !state.dearrowTitle)) &&
        !state.originalLookupStarted) {
      const lookup = loadOriginalTitle(id);
      if (lookup) {
        state.originalLookupStarted = true;
        lookup.then(original => {
          state.untranslated = original;
          schedule();
        });
      }
    }
    const selectedTitle = (dearrowEnabled && state.dearrowTitle) ||
      (originalEnabled && state.untranslated) || state.originalTitle;
    if (title.textContent !== selectedTitle) title.textContent = selectedTitle;
    state.appliedTitle = selectedTitle;
    if (!configRead('enableDeArrow')) {
      card.removeAttribute(badge);
      if (background === state.appliedImage) image.style.backgroundImage = state.originalImage;
      return;
    }
    if (!state.data && !state.pending && (!state.retryAt || Date.now() >= state.retryAt)) {
      state.pending = true;
      getBranding(id, true).then(data => {
        state.pending = false;
        if (!data) {
          state.retryAt = Date.now() + 5000;
          setTimeout(schedule, 5000);
          return;
        }
        state.data = data;
        state.dearrowTitle = replacementTitle(data);
        schedule();
      });
    }
    const data = state.data;
    const unavailable = data === noBranding || (Array.isArray(data?.titles) &&
      Array.isArray(data.thumbnails) && !Number.isFinite(data.randomTime) &&
      !preferredCandidate(data.titles) && !preferredCandidate(data.thumbnails));
    const hasVideoDuration = /^(?:\d+:)?\d+:\d{2}$/.test(parts.durationBadge.textContent.trim());
    card.toggleAttribute(badge, configRead('showDeArrowUnavailable') && unavailable && hasVideoDuration);
    if (!configRead('enableDeArrowThumbnails')) {
      if (background === state.appliedImage) image.style.backgroundImage = state.originalImage;
      return;
    }
    if (!state.data) return;
    if (!state.thumbnailStarted) {
      state.thumbnailStarted = true;
      loadThumbnail(id, state.data)?.then(url => {
        if (url) {
          state.thumbnail = url;
          schedule();
        }
      });
    }
    if (state.thumbnail && background !== state.appliedImage) {
      image.style.backgroundImage = `url("${state.thumbnail}")`;
      state.appliedImage = image.style.backgroundImage;
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      for (const card of document.querySelectorAll(cardSelector)) {
        const { top, right, bottom, left, height } = card.getBoundingClientRect();
        if (height && top < innerHeight + 160 && bottom > -160 && left < innerWidth + 160 && right > -160) {
          updateCard(card);
        }
      }
    });
  }

  new MutationObserver(mutations => {
    if (mutations.some(affectsRenderedCard)) schedule();
  }).observe(document, {
    childList: true,
    characterData: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['style', 'src']
  });
  window.addEventListener('scroll', schedule, true);
  window.addEventListener('resize', schedule);
  window.addEventListener('keydown', schedule);
  configChangeEmitter.addEventListener('configChange', ({ detail: { key } }) => {
    if (key === 'enableDeArrow' || key === 'enableDeArrowThumbnails' || key === 'showDeArrowUnavailable') {
      schedule();
    }
  });
  schedule();
}

export default function installDeArrow(getVideoOwner) {
  if (typeof document === 'object') watchRenderedCards();
  install(getVideoOwner);
}

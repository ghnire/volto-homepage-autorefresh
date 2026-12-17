import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import config from '@plone/volto/registry';
import { useDispatch } from 'react-redux';
import { getQueryStringResults } from '@plone/volto/actions/querystringsearch/querystringsearch';
import {
  getListingSearchPayload,
  getListingCurrentPage,
  getListingReduxQuery,
} from './listingQuery';

const MIN_INTERVAL_SECONDS = 10;
const DEFAULT_INTERVAL_SECONDS = 60;
const MAX_BACKOFF_MS = 300000;

/**
 * Recursively discover enabled Listing blocks.
 */
function getDynamicListings(content) {
  const listings = [];
  const visited = new WeakSet();

  function traverse(container, parentPath = '') {
    if (!container || typeof container !== 'object' || visited.has(container)) {
      return;
    }

    visited.add(container);

    const blocks = container.blocks || {};
    const layout = container.blocks_layout?.items;
    const blockIds = Array.isArray(layout) ? layout : Object.keys(blocks);

    blockIds.forEach((id) => {
      const block = blocks[id];

      if (!block || typeof block !== 'object') {
        return;
      }

      const blockPath = parentPath ? `${parentPath}/${id}` : id;

      if (
        block['@type'] === 'listing' &&
        block.dynamicUpdateEnabled === true &&
        Array.isArray(block.querystring?.query) &&
        block.querystring.query.length > 0
      ) {
        listings.push({
          ...block,
          id,
          monitorId: blockPath,
        });
      }

      // Standard Volto containers, including Grid.
      if (block.blocks && block.blocks_layout) {
        traverse(block, blockPath);
      }

      // Containers that store their children under data,
      // including @eeacms/volto-columns-block.
      if (block.data?.blocks && block.data?.blocks_layout) {
        traverse(block.data, blockPath);
      }
    });
  }

  traverse(content);

  return listings;
}

/**
 * Determine the polling interval.
 */
function getPollingInterval(block) {
  const configured = Number(block.dynamicUpdateInterval);

  const seconds =
    Number.isFinite(configured) && configured > 0
      ? configured
      : DEFAULT_INTERVAL_SECONDS;

  return Math.max(MIN_INTERVAL_SECONDS, seconds) * 1000;
}

/**
 * Fetch JSON from the Plone REST API.
 */
async function fetchJSON(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
    headers: {
      Accept: 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${url}`);
  }

  return response.json();
}

async function preserveScrollPosition(refresh) {
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;

  try {
    return await refresh();
  } finally {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.scrollTo({
          left: scrollX,
          top: scrollY,
          behavior: 'instant',
        });
      });
    });
  }
}

/**
 * Create a fingerprint of Listing results.
 */
async function getListingFingerprint(
  block,
  apiBasePath,
  pathname,
  currentPage,
  signal,
) {
  const base = apiBasePath.replace(/\/$/, '');
  const pagePath = pathname === '/' ? '' : pathname.replace(/\/$/, '');
  const endpoint = `${base}${pagePath}/@querystring-search`;

  const payload = getListingSearchPayload(block, currentPage);

  const useGet = config.settings.querystringSearchGet === true;

  const requestUrl = useGet
    ? `${endpoint}?query=${encodeURIComponent(JSON.stringify(payload))}`
    : endpoint;

  const result = await fetchJSON(requestUrl, {
    method: useGet ? 'GET' : 'POST',
    signal,
    headers: {
      ...(useGet ? {} : { 'Content-Type': 'application/json' }),
      'Cache-Control': 'no-cache',
    },
    ...(useGet ? {} : { body: JSON.stringify(payload) }),
  });

  return JSON.stringify({
    total: result.items_total,

    items: (result.items || []).map((item) => ({
      id: item['@id'],
      title: item.title,
      description: item.description,
      modified: item.modified,
      effective: item.effective,
      expires: item.expires,
      start: item.start,
      end: item.end,
    })),
  });
}

/**
 * Site-wide Listing block auto-refresh.
 */
export default function HomepageAutoRefresh({ content }) {
  const location = useLocation();
  const dispatch = useDispatch();
  const settings = config.settings.homepageAutoRefresh || {};
  const refreshMode = settings.refreshMode || 'component';
  const apiBasePath = settings.apiBasePath || '/++api++';
  const pathname = location.pathname;
  const search = location.search;

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    if (/(?:\/edit|\/add)(?:\/|$)/.test(pathname)) {
      return undefined;
    }

    if (!content?.blocks) {
      return undefined;
    }

    const listings = getDynamicListings(content);
    listings.forEach((block) => {
      block.currentPage = getListingCurrentPage(content, block.id, search);
    });

    let cancelled = false;
    let reloading = false;

    const pollers = [];

    /**
     * Create an independent polling controller for each Listing.
     */
    listings.forEach((block) => {
      const intervalMs = getPollingInterval(block);

      const state = {
        baseline: null,
        failures: 0,
        timer: null,
        controller: null,
        busy: false,
      };

      function clearTimer() {
        if (state.timer !== null) {
          window.clearTimeout(state.timer);
          state.timer = null;
        }
      }

      function abortRequest() {
        if (state.controller) {
          state.controller.abort();
          state.controller = null;
        }
      }

      function schedule(delay) {
        clearTimer();

        if (cancelled || reloading || document.visibilityState !== 'visible') {
          return;
        }

        state.timer = window.setTimeout(check, delay);
      }

      async function check() {
        if (
          cancelled ||
          reloading ||
          state.busy ||
          document.visibilityState !== 'visible'
        ) {
          return;
        }

        clearTimer();

        state.busy = true;

        const controller = new AbortController();
        state.controller = controller;

        try {
          const fingerprint = await getListingFingerprint(
            block,
            apiBasePath,
            pathname,
            block.currentPage,
            controller.signal,
          );

          if (
            cancelled ||
            reloading ||
            controller.signal.aborted ||
            document.visibilityState !== 'visible'
          ) {
            return;
          }

          state.failures = 0;

          if (fingerprint !== state.baseline) {
            if (refreshMode === 'component') {
              const subrequestID = content?.UID
                ? `${content.UID}-${block.id}`
                : block.id;

              // Wait for Volto's API request to succeed.
              await preserveScrollPosition(() =>
                dispatch(
                  getQueryStringResults(
                    pathname,
                    getListingReduxQuery(block),
                    subrequestID,
                    block.currentPage,
                  ),
                ),
              );

              // Do not update state after navigation or unmount.
              if (cancelled || reloading || controller.signal.aborted) {
                return;
              }

              // Only advance the baseline after a successful refresh.
              state.baseline = fingerprint;
            } else {
              reloading = true;
              window.location.reload();
              return;
            }
          }

          schedule(intervalMs);
        } catch (error) {
          if (
            cancelled ||
            reloading ||
            controller.signal.aborted ||
            error.name === 'AbortError'
          ) {
            return;
          }

          state.failures += 1;

          const backoff = Math.min(
            intervalMs * 2 ** state.failures,
            MAX_BACKOFF_MS,
          );

          console.warn(
            `[AutoRefresh] Polling failed for Listing ${block.id}. ` +
              `Retrying in ${backoff / 1000}s.`,
            error,
          );

          schedule(backoff);
        } finally {
          if (state.controller === controller) {
            state.controller = null;
          }

          state.busy = false;
        }
      }

      function pause() {
        clearTimer();
        abortRequest();
      }

      function resume() {
        if (
          !cancelled &&
          !reloading &&
          document.visibilityState === 'visible'
        ) {
          if (!state.busy) {
            check();
          }
        }
      }

      pollers.push({
        pause,
        resume,
      });

      // Establish the initial fingerprint.
      resume();
    });

    /**
     * Handle browser tab visibility changes.
     */
    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        pollers.forEach((poller) => poller.pause());
      } else {
        pollers.forEach((poller) => poller.resume());
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);

    /**
     * Cleanup on navigation or unmount.
     */
    return () => {
      cancelled = true;

      document.removeEventListener('visibilitychange', handleVisibilityChange);

      pollers.forEach((poller) => poller.pause());
    };
  }, [pathname, search, content, apiBasePath, refreshMode, dispatch]);

  return null;
}

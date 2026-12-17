import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import config from '@plone/volto/registry';

const MIN_INTERVAL_SECONDS = 10;
const DEFAULT_INTERVAL_SECONDS = 60;

/**
 * Recursively discover enabled Listing blocks.
 *
 * Supports:
 * - Top-level Listing blocks
 * - Listing blocks inside Grid blocks
 * - Multiple levels of nested Grid blocks
 *
 * Each Listing block retains its own polling configuration.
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

      // Check whether this is an enabled Listing block.
      if (
        block['@type'] === 'listing' &&
        block.dynamicUpdateEnabled === true &&
        Array.isArray(block.querystring?.query) &&
        block.querystring.query.length > 0
      ) {
        listings.push({
          ...block,
          id: blockPath,
        });
      }

      // Recursively inspect nested containers.
      if (block.blocks && block.blocks_layout) {
        traverse(block, blockPath);
      }
    });
  }

  traverse(content);

  return listings;
}

/**
 * Determine the polling interval for a Listing block.
 * Minimum: 10 seconds.
 * Default: 60 seconds.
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
 * Build the REST API query using the Listing block configuration.
 */
function getSearchPayload(block) {
  const querystring = block.querystring;

  return {
    ...querystring,
    query: querystring.query,
    limit: querystring.limit ?? block.b_size ?? 20,
    b_start: 0,
    fullobjects: false,
    metadata_fields: ['modified'],
  };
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

/**
 * Create a fingerprint of the Listing block results.
 */
async function getListingFingerprint(block, apiBasePath, pathname) {
  const base = apiBasePath.replace(/\/$/, '');

  // Use the current page as the query context.
  const pagePath = pathname === '/' ? '' : pathname.replace(/\/$/, '');

  const endpoint = `${base}${pagePath}/@querystring-search`;

  const result = await fetchJSON(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
    },
    body: JSON.stringify(getSearchPayload(block)),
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
 *
 * Monitors enabled Listing blocks on the current page.
 * Each Listing block has its own polling interval.
 *
 * Reloads the page when monitored results change.
 */
export default function HomepageAutoRefresh({ content }) {
  const location = useLocation();

  const settings = config.settings.homepageAutoRefresh || {};

  const apiBasePath = settings.apiBasePath || '/++api++';

  const pathname = location.pathname;

  useEffect(() => {
    // Browser-only functionality.
    if (typeof window === 'undefined') {
      return undefined;
    }

    // Never poll while editing or adding content.
    if (/(?:\/edit|\/add)(?:\/|$)/.test(pathname)) {
      return undefined;
    }

    // Wait until the current page content is available.
    if (!content?.blocks) {
      return undefined;
    }

    let cancelled = false;
    let reloading = false;

    const timers = [];

    const listings = getDynamicListings(content);

    listings.forEach((block) => {
      const intervalMs = getPollingInterval(block);

      let baseline = null;
      let busy = false;

      async function check() {
        if (
          cancelled ||
          reloading ||
          busy ||
          document.visibilityState !== 'visible'
        ) {
          return;
        }

        busy = true;

        try {
          const fingerprint = await getListingFingerprint(
            block,
            apiBasePath,
            pathname,
          );

          if (cancelled || reloading) {
            return;
          }

          // Establish the initial result fingerprint.
          if (baseline === null) {
            baseline = fingerprint;
            return;
          }

          // Reload when the Listing results change.
          if (fingerprint !== baseline) {
            reloading = true;

            window.location.reload();
          }
        } catch (error) {
          if (!cancelled) {
            console.warn(
              `[AutoRefresh] Polling failed for Listing ${block.id}`,
              error,
            );
          }
        } finally {
          busy = false;
        }
      }

      // Establish the initial fingerprint.
      check();

      // Start independent polling.
      const timer = window.setInterval(check, intervalMs);

      timers.push(timer);
    });

    // Stop all timers when navigating away or unmounting.
    return () => {
      cancelled = true;

      timers.forEach((timer) => {
        window.clearInterval(timer);
      });
    };
  }, [pathname, content, apiBasePath]);

  return null;
}

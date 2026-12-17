import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import config from '@plone/volto/registry';

const MIN_INTERVAL_SECONDS = 10;
const DEFAULT_INTERVAL_SECONDS = 60;

/**
 * Find enabled Listing blocks in the current page.
 */
function getDynamicListings(content) {
  const blocks = content?.blocks || {};
  const layout = content?.blocks_layout?.items || Object.keys(blocks);

  return layout
    .filter((id) => blocks[id])
    .map((id) => ({
      id,
      ...blocks[id],
    }))
    .filter(
      (block) =>
        block['@type'] === 'listing' &&
        block.dynamicUpdateEnabled === true &&
        Array.isArray(block.querystring?.query) &&
        block.querystring.query.length > 0,
    );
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
    console.log('[AutoRefresh] Current page:', pathname);

    console.log('[AutoRefresh] Content type:', content?.['@type']);

    console.log('[AutoRefresh] Blocks:', content?.blocks);

    console.log('[AutoRefresh] Blocks layout:', content?.blocks_layout);
    Object.entries(content?.blocks || {}).forEach(([id, block]) => {
      console.log('[AutoRefresh] Block:', {
        id,
        type: block['@type'],
        dynamicUpdateEnabled: block.dynamicUpdateEnabled,
        dynamicUpdateInterval: block.dynamicUpdateInterval,
        querystring: block.querystring,
      });
    });

    const listings = getDynamicListings(content);

    console.log(
      `[AutoRefresh] Monitoring ${listings.length} Listing block(s) on ${pathname}`,
    );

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
            console.log(
              `[AutoRefresh] Listing ${block.id} changed. Reloading ${pathname}`,
            );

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

      console.log(
        `[AutoRefresh] Listing ${block.id}: ${intervalMs / 1000}s interval`,
      );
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

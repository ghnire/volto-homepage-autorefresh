import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import config from '@plone/volto/registry';

const MIN_INTERVAL_SECONDS = 10;
const DEFAULT_INTERVAL_SECONDS = 60;

/**
 * Find Listing blocks that have dynamic updates enabled.
 */
function getDynamicListings(content) {
  const blocks = content?.blocks || {};
  const layout = content?.blocks_layout?.items || Object.keys(blocks);

  return layout
    .map((id) => ({
      id,
      ...blocks[id],
    }))
    .filter(
      (block) =>
        block['@type'] === 'listing' &&
        block.dynamicUpdateEnabled === true &&
        Array.isArray(block.querystring?.query),
    );
}

/**
 * Determine the polling interval for a Listing block.
 * Invalid values fall back to the default.
 * Values below 10 seconds are clamped to 10 seconds.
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
 * Build the REST API query from the Listing block configuration.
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
 * Fetch JSON from Plone.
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
 * Create a fingerprint of the current Listing results.
 */
async function getListingFingerprint(block, apiBasePath) {
  const base = apiBasePath.replace(/\/$/, '');

  const result = await fetchJSON(`${base}/@querystring-search`, {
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
 * Homepage auto-refresh component.
 *
 * Each enabled Listing block has its own polling interval.
 * A changed result triggers a full homepage reload.
 */
export default function HomepageAutoRefresh() {
  const location = useLocation();

  const settings = config.settings.homepageAutoRefresh || {};

  const homepagePath = settings.homepagePath || '/';
  const apiBasePath = settings.apiBasePath || '/++api++';

  useEffect(() => {
    if (typeof window === 'undefined' || location.pathname !== homepagePath) {
      return undefined;
    }

    let cancelled = false;
    let reloading = false;

    const timers = [];
    const controllers = [];

    async function initialize() {
      try {
        const base = apiBasePath.replace(/\/$/, '');

        const controller = new AbortController();
        controllers.push(controller);

        // Retrieve the homepage's Listing block configurations.
        const content = await fetchJSON(`${base}/`, {
          signal: controller.signal,
          headers: {
            'Cache-Control': 'no-cache',
          },
        });

        if (cancelled) return;

        const listings = getDynamicListings(content);

        console.log(
          `[HomepageAutoRefresh] Monitoring ${listings.length} Listing block(s)`,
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
              );

              if (cancelled || reloading) return;

              if (baseline !== null && fingerprint !== baseline) {
                console.log(
                  `[HomepageAutoRefresh] Listing ${block.id} changed. Reloading.`,
                );

                reloading = true;
                window.location.reload();
                return;
              }

              baseline = fingerprint;
            } catch (error) {
              if (!cancelled) {
                console.warn(
                  `[HomepageAutoRefresh] Polling failed for ${block.id}`,
                  error,
                );
              }
            } finally {
              busy = false;
            }
          }

          // Establish initial fingerprint.
          check();

          // Start independent polling for this Listing block.
          const timer = window.setInterval(check, intervalMs);
          timers.push(timer);

          console.log(
            `[HomepageAutoRefresh] Listing ${block.id}: ${intervalMs / 1000}s interval`,
          );
        });
      } catch (error) {
        if (!cancelled && error.name !== 'AbortError') {
          console.warn('[HomepageAutoRefresh] Initialization failed!', error);
        }
      }
    }

    initialize();

    return () => {
      cancelled = true;

      controllers.forEach((controller) => controller.abort());

      timers.forEach((timer) => {
        window.clearInterval(timer);
      });
    };
  }, [location.pathname, homepagePath, apiBasePath]);

  return null;
}

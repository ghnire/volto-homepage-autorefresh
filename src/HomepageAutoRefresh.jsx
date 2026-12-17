import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import config from '@plone/volto/registry';

const stable = (value) => JSON.stringify(value);

function listingBlocks(content) {
  const blocks = content?.blocks || {};

  return (content?.blocks_layout?.items || Object.keys(blocks))
    .map((id) => blocks[id])
    .filter(
      (block) =>
        block?.['@type'] === 'listing' &&
        Array.isArray(block?.querystring?.query),
    );
}

function searchPayload(block) {
  const querystring = block.querystring;

  return {
    query: querystring.query,
    ...(querystring.sort_on && {
      sort_on: querystring.sort_on,
    }),
    ...(querystring.sort_order && {
      sort_order: querystring.sort_order,
    }),
    limit: querystring.limit ?? block.b_size ?? 20,
    b_start: 0,
    fullobjects: false,
  };
}

function itemFingerprint(item) {
  return {
    id: item['@id'],
    title: item.title,
    description: item.description,
    modified: item.modified,
    effective: item.effective,
    expires: item.expires,
    start: item.start,
    end: item.end,
  };
}

async function jsonFetch(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
    headers: { Accept: 'application/json', ...(options.headers || {}) },
  });
  if (!response.ok)
    throw new Error(`Homepage watcher: HTTP ${response.status}`);
  return response.json();
}

async function snapshot(apiBasePath) {
  const base = apiBasePath.replace(/\/$/, '');

  console.log('[HomepageAutoRefresh] Fetching homepage:', `${base}/`);

  const content = await jsonFetch(`${base}/`, {
    headers: { 'Cache-Control': 'no-cache' },
  });

  console.log('[HomepageAutoRefresh] Homepage content:', content);

  const listings = listingBlocks(content);

  console.log('[HomepageAutoRefresh] Listing blocks found:', listings.length);

  if (!listings.length) return null;

  const results = await Promise.all(
    listings.map(async (block) => {
      const response = await jsonFetch(`${base}/@querystring-search`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
        },
        body: JSON.stringify(searchPayload(block)),
      });
      return {
        criteria: searchPayload(block),
        total: response.items_total,
        items: (response.items || []).map(itemFingerprint),
      };
    }),
  );
  return stable(results);
}

/** Mount once inside the site's existing React Router, outside the editing UI. */
export default function HomepageAutoRefresh() {
  const location = useLocation();
  const options = config.settings.homepageAutoRefresh || {};
  const homepagePath = options.homepagePath || '/';
  const intervalMs = Math.max(10000, Number(options.intervalMs) || 60000);
  const apiBasePath = options.apiBasePath || '/++api++';

  useEffect(() => {
    if (typeof window === 'undefined' || location.pathname !== homepagePath)
      return undefined;
    // Never reload during CMS editing or when an editor toolbar is present.
    const isEditing = () =>
      /(?:\/edit|\/add)(?:\/|$)/.test(window.location.pathname);
    let cancelled = false;
    let busy = false;
    let baseline = null;

    const check = async () => {
      if (
        cancelled ||
        busy ||
        document.visibilityState !== 'visible' ||
        isEditing()
      )
        return;
      busy = true;
      try {
        const current = await snapshot(apiBasePath);
        console.log('[HomepageAutoRefresh] Checking listing changes');
        if (cancelled || current === null) return;
        if (baseline !== null && current !== baseline) {
          window.location.reload();
          return;
        }
        baseline = current;
      } catch (error) {
        // Failed requests should not cause a reload or replace the baseline.
        console.warn('Homepage auto-refresh check failed:', error);
      } finally {
        busy = false;
      }
    };

    check();
    const timer = window.setInterval(check, intervalMs);
    document.addEventListener('visibilitychange', check);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [location.pathname, homepagePath, intervalMs, apiBasePath]);

  return null;
}

# volto-homepage-autorefresh

A Volto add-on that automatically reloads the current page when the results of an enabled Listing block change. Works on any page, including Listing blocks inside standard Volto Grid blocks.

**Current version: v0.5.0 (Production Hardening)**

## Features

- Site-wide monitoring of standard Volto Listing blocks.
- Recursive discovery of Listing blocks nested in containers using `blocks` and `blocks_layout.items` (including standard Grid blocks).
- Per-Listing editor controls: enable/disable dynamic updates and configure a polling interval.
- Minimum polling interval: **10 seconds**; default: **60 seconds**.
- Full-page reload when monitored results change.
- Pauses polling and aborts active requests when the browser tab becomes hidden.
- Checks immediately when the tab becomes visible again.
- Prevents overlapping requests for each Listing block.
- Cancels requests and clears timers when navigating away or unmounting.
- Keeps the last successful fingerprint across transient errors; retries with exponential backoff, capped at **5 minutes**.
- No changes to Volto core are required.

## Compatibility

Developed and manually tested with **Volto 18.7.0** and **Plone 6.0.14**. Compatibility with other versions has not been established.

## Installation

Install this add-on in your Volto frontend using your existing pnpm workspace/package setup, then include `volto-homepage-autorefresh` in the project's add-on configuration. Restart the frontend after changing add-on registration.

The add-on's `applyConfig` registers the Listing editor schema and wraps the relevant page views. For container block configurations that clone their own `blocksConfig`, the add-on recursively registers the Listing schema enhancer against the configurations available at initialization. **Load this add-on after add-ons that register additional container block configurations.**

The REST API base path defaults to `/++api++`. It can be configured through `config.settings.homepageAutoRefresh.apiBasePath`.

## Editor configuration

1. Edit a page containing a Listing block, either at the top level or inside a supported Grid.
2. Select the Listing block and open **Dynamic updates** in the sidebar.
3. Enable **Enable dynamic updates**.
4. Set **Update interval (seconds)**, at least 10 seconds. If unspecified, the watcher defaults to 60 seconds.
5. Configure at least one Listing **Criteria** query condition and save the page.

**Important:** Listings without a nonempty `querystring.query` array are not monitored. Plone's `@querystring-search` endpoint rejects an empty query with `BadRequest: No query supplied`.

Each enabled Listing block is monitored independently. The add-on does not poll while editing or adding content.

## How monitoring works

1. On the current page, recursively find enabled Listing blocks with nonempty query criteria.
2. POST each Listing's query to the page-context REST endpoint, for example `/++api++/news/@querystring-search`.
3. Establish a baseline fingerprint from the initial successful response. The fingerprint includes the total result count and returned item metadata such as ID, title, description, modification and date fields.
4. Compare subsequent successful responses with the baseline. If a fingerprint changes, reload the entire page.

The request uses the Listing's query, result limit, `b_start: 0`, `fullobjects: false`, and `metadata_fields: ['modified']`. The watcher observes the returned result window, not necessarily every item in a paginated collection.

## v0.5.0: Production hardening

### Visibility-aware polling

- While the tab is visible, each Listing follows its own configured interval.
- When the tab becomes hidden, scheduled timers are cleared and active requests are aborted.
- When the tab becomes visible again, each Listing is checked immediately, then normal scheduling resumes.
- A pending-resume safeguard handles rapid hide/show transitions while an aborted request is still settling.

### Request lifecycle

- Only one request per Listing may be active at a time.
- Requests receive an `AbortController` signal.
- Navigating to another page or unmounting the watcher aborts outstanding requests and clears scheduled timers.
- Intentional aborts are not treated as backend failures.

### Error recovery and backoff

- Failed requests do not trigger page reloads or replace the last successful fingerprint.
- Consecutive failures increase the retry delay exponentially, up to 300 seconds.
- A successful response resets the failure count and restores the normal polling interval.

For a 10-second interval, retry delays after successive failures are 20, 40, 80, 160, and 300 seconds (capped thereafter).

## Testing checklist

- [ ] Top-level Listing: editor settings appear once and polling works.
- [ ] Grid-nested Listing: editor settings appear once and polling works.
- [ ] Two Listings with different intervals poll independently.
- [ ] A change to a returned item causes a full-page reload.
- [ ] Hidden tab: no new polls; active requests are cancelled.
- [ ] Returning to the tab triggers an immediate check.
- [ ] Rapid tab switching does not stall polling.
- [ ] Blocking `@querystring-search` produces backoff without reload.
- [ ] Restoring the endpoint resumes polling at the configured interval.
- [ ] Navigation cancels old-page requests; no new old-page requests start.

These v0.5.0 behaviors were manually tested in the development environment. Automated regression tests remain a future improvement.

## Limitations

- The refresh action is a **full-page reload**, not a partial Listing update.
- Nested discovery requires container data in Volto's `blocks` / `blocks_layout` format; arbitrary third-party container formats are not supported automatically.
- Additional container block configurations created after this add-on initializes may need add-on load-order adjustments.
- Listings without explicit, nonempty query criteria are skipped.
- Polling queries should be validated against the actual Listing rendering for relative paths, sorting, permissions, and other Listing-specific behavior before broad production rollout.
- Fingerprints cover the returned result window; changes outside that window may not be detected until they affect the returned results.

## Version history

- **v0.1.0:** Initial homepage auto-refresh.
- **v0.2.0:** Editor-controlled per-Listing polling and modification-aware fingerprints.
- **v0.3.0:** Site-wide monitoring on all supported page views.
- **v0.4.0:** Nested Listing discovery, recursive schema registration, and idempotent editor schema enhancement.
- **v0.5.0:** Visibility-aware polling, request cancellation, overlap prevention, failure backoff, and recovery.

## License

Refer to the repository's license file for license terms.

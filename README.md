# volto-homepage-autorefresh

Volto add-on that monitors enabled Listing blocks and reloads the current page when their query results change. Supports top-level and nested Grid Listing blocks.

Version: 0.6.0 (Reliable Change Detection)

## Compatibility

Developed and manually validated with Plone 6.0.14 and Volto 18.7.0. Other versions are not yet verified.

## Features

- Monitoring on all supported page views, including standard Grid-nested Listing blocks.
- Editor-controlled enable/disable and per-Listing polling interval (minimum 10 seconds; default 60 seconds).
- Recursive Listing discovery and recursive, idempotent schema registration for available nested block configurations.
- Full-page reload when monitored query results change.
- Pauses polling when the tab is hidden and immediately checks again when visible.
- One active request per Listing, with cancellation on navigation/unmount.
- Failure recovery with exponential backoff, capped at 300 seconds; failed requests do not replace the last successful fingerprint.
- v0.6.0 query alignment with Volto 18.7.0, including path depth, sort order, batch size, pagination, and configured GET/POST method.

## Installation and configuration

Install the package in your Volto frontend's pnpm workspace and register `volto-homepage-autorefresh` in your project's add-on list. Restart the frontend after changes to add-on registration.

The add-on's `applyConfig` registers editor settings and wraps supported page views. Load it after add-ons that register custom nested block configurations so those configurations can be discovered.

The default REST API base path is `/++api++`. Override it through `config.settings.homepageAutoRefresh.apiBasePath` if necessary.

Do not permanently set `config.settings.querystringSearchGet` in this add-on. The watcher follows the host Volto application's setting: POST with JSON by default, or GET with an encoded `query` URL parameter when enabled.

## Editor setup

1. Edit a page containing a Listing block, including a Listing inside a standard Grid.
2. Select the Listing and open the **Dynamic updates** fieldset.
3. Enable dynamic updates and set the interval in seconds (at least 10).
4. Configure at least one Listing criterion and save.

Listings without a nonempty `querystring.query` are intentionally skipped. The Plone REST API rejects an empty query with `BadRequest: No query supplied`.

## How monitoring works

1. Discover enabled Listing blocks recursively in `blocks` / `blocks_layout.items` containers.
2. Build a query matching Volto's Listing query conventions, without mutating saved block data.
3. Query the current page context, for example `/++api++/news/@querystring-search`.
4. Establish a baseline fingerprint from the first successful response.
5. Compare later responses and reload the page when the returned result set changes.

The fingerprint includes `items_total` and ordered item data such as `@id`, title, description, `modified`, and date fields. It can detect additions, deletions, modifications, and reordered returned results. Only the returned result window is monitored.

## v0.6.0: Query equivalence and pagination

The `src/listingQuery.js` helper aligns the polling request with Volto 18.7.0's Listing query handling:

- Uses `querystring.b_size` or Volto's `settings.defaultPageSize` (25 in the tested environment).
- Preserves configured `limit`, `query`, `sort_on`, and `sort_order`.
- Applies Volto's `depth` transformation to path criteria (`path::depth`).
- Converts boolean sort order to `ascending` or `descending`.
- Computes `b_start` from the current page and batch size.
- Uses the host application's `settings.querystringSearchGet` to choose GET or POST.

The watcher reads Listing pagination from the URL using Volto's `findBlocks()` and `slugify()` conventions. A single Listing/Search pagination block uses `page`; multiple pagination blocks use a block-specific key. Nested Listing blocks count toward this decision. The local Listing block ID is kept separate from the watcher's unique nested monitor ID.

Changing the active pagination page restarts monitoring with a fresh baseline, so navigation between result pages is not mistaken for a content change.

Note: Normal Volto Listing variations can request different metadata or full objects. The watcher uses metadata suitable for fingerprinting; exact payload equality is not required, but matching item identities, order, and totals are important.

## v0.5.0: Polling reliability

- Polling stops while the browser tab is hidden; pending requests are aborted.
- Returning to the tab triggers an immediate check, including after rapid tab switching.
- Independent per-Listing scheduling prevents overlapping requests.
- Timers and requests are cleaned up on route changes and unmount.
- Transient errors preserve the previous successful baseline and retry with exponential backoff.
- For a 10-second interval, successive failure delays are 20, 40, 80, 160, then 300 seconds maximum. Successful requests reset the failure counter.

## Validation checklist

- [x] Top-level and Grid-nested Listing discovery and editor settings.
- [x] Independent polling and v0.5.0 visibility, cancellation, backoff, and recovery behavior.
- [x] Query criteria, sorting, default batch size, and first-page result equivalence on tested Listings.
- [x] Current-page pagination, including multiple and nested Listings.
- [x] POST and GET modes in the test environment.
- [x] New, modified, deleted, and reordered Listing results trigger refresh.

These are manual validation results reported for the test environment, not an automated cross-version test suite.

## Limitations

- Refresh is a full-page reload, not an in-place block update.
- Nested discovery supports `blocks` and `blocks_layout` containers such as standard Volto Grid; other container formats may require adaptation.
- Configuration registration sees nested `blocksConfig` entries available at initialization; add-on load order matters.
- Empty-query Listing blocks are not monitored.
- Only the active returned result window is fingerprinted, not all pages of a paginated result set.
- Query equivalence and visibility should also be tested with anonymous users and production-specific Listing variations and permissions before v1.0.0.
- Automated regression tests are planned, not yet included in the documented validation.

## Version history

- v0.1.0: Initial homepage refresh.
- v0.2.0: Per-Listing editor settings and polling.
- v0.3.0: Site-wide page monitoring.
- v0.4.0: Nested Listing discovery and idempotent recursive schema registration.
- v0.5.0: Visibility-aware polling, cancellation, overlap prevention, and failure recovery.
- v0.6.0: Volto-aligned queries, active-page pagination, GET/POST compatibility, and validated change detection.

## License

See the repository's license file for applicable terms.

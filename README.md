# volto-homepage-autorefresh

A Volto add-on that monitors enabled Listing blocks and refreshes their results when content changes. Supports top-level and nested Grid Listings without modifying Volto core.

Current development version: 0.7.0

## Compatibility

Developed and manually tested with Plone 6.0.14 and Volto 18.7.0. Other versions have not been validated.

## Features

- Site-wide monitoring of enabled Listing blocks, including Listings nested inside standard Volto Grids.
- Editor-controlled enable/disable and per-Listing polling interval (minimum 10 seconds, default 60 seconds).
- Component-only refresh by default in v0.7.0, preserving the page and scroll offset.
- Optional full-page reload mode for applications that prefer the earlier behavior.
- Independent Redux subrequests for each Listing, including nested Listings.
- Query alignment with Volto's sorting, depth, batch size, current-page pagination and GET/POST configuration.
- Detection of additions, modifications, deletions and reordered results in the returned Listing window.
- Visibility-aware polling, overlap prevention, request cancellation on navigation and exponential backoff after failures (up to 300 seconds).
- Recursive, idempotent editor schema registration for available nested block configurations.

## Installation

Install the package in your Volto frontend's pnpm workspace and register `volto-homepage-autorefresh` in your project's add-on list. Restart the frontend after changes to add-on registration.

Load this add-on after add-ons that register additional nested block configurations, so their Listing schemas can be enhanced.

## Refresh modes (v0.7.0)

The default is `component`: when polling detects a change, the add-on dispatches Volto's existing `getQueryStringResults` Redux action for the affected Listing. Other Listings and the surrounding page do not need to reload. Scroll offset is restored after the component refresh.

To opt into the previous full-page behavior, configure the consuming Volto application with:

```javascript
config.settings.homepageAutoRefresh = {
  ...config.settings.homepageAutoRefresh,
  refreshMode: 'page',
};
```

Supported values:

- `component` (default): update only the affected Listing through Volto Redux.
- `page`: call `window.location.reload()` when a monitored Listing changes.

The add-on's `applyConfig` should initialize defaults without overriding explicit application settings:

```javascript
config.settings.homepageAutoRefresh = {
  apiBasePath: '/++api++',
  refreshMode: 'component',
  ...(config.settings.homepageAutoRefresh || {}),
};
```

The watcher should also use `settings.refreshMode || 'component'` as its fallback. Refresh mode is a frontend configuration option; v0.7.0 does not include an administrator control panel or backend companion package.

## Editor setup

1. Edit a page containing a Listing block, including a Listing inside a supported Grid.
2. Open the Listing's **Dynamic updates** fieldset.
3. Enable dynamic updates and set the polling interval in seconds (minimum 10).
4. Configure at least one Listing criterion, then save.

Listings with an empty or missing `querystring.query` are intentionally skipped because Plone's `@querystring-search` endpoint rejects empty queries.

## How monitoring works

1. Discover enabled Listing blocks recursively from `blocks` and `blocks_layout.items`.
2. Build a query matching Volto's Listing query conventions without modifying saved block data.
3. Poll the current page context, such as `/++api++/news/@querystring-search`.
4. Establish a baseline fingerprint from the first successful result.
5. On a changed fingerprint, refresh the affected Listing in `component` mode or reload the page in `page` mode.

The fingerprint includes the total result count and ordered item data, including item IDs and modification metadata. The watcher monitors the currently displayed result page, not every page of a paginated collection.

### Component refresh reliability

In `component` mode, the watcher targets the Listing's Redux subrequest using the page UID and the actual local Listing block ID, not the nested monitoring path. It dispatches the untransformed Listing query so Volto can apply its own query transformations.

The baseline advances only after the Redux API request succeeds. A failed request leaves the previous baseline intact so subsequent polling can retry. The existing polling lifecycle includes exponential backoff and navigation guards. The component refresh request itself is handled by Volto's API middleware and is not necessarily aborted when navigating away.

The scroll-restoration helper saves `window.scrollX` and `window.scrollY` before refresh and restores the offsets after rendering. This preserves an absolute scroll offset, not necessarily the exact same visible item when content above it is inserted or removed.

## Polling reliability (v0.5.0)

- Pause polling and abort active polling requests while the tab is hidden.
- Check immediately on returning to the tab, including rapid hide/show transitions.
- Keep at most one active polling request per Listing.
- Clear polling timers and abort polling requests on navigation/unmount.
- Preserve the last successful fingerprint after errors and retry with exponential backoff capped at 300 seconds.

For a 10-second interval, retry delays are 20, 40, 80, 160, then 300 seconds maximum. Successful requests restore the normal interval.

## Query and pagination behavior (v0.6.0)

The `src/listingQuery.js` helper uses Volto's configured `defaultPageSize` (25 in the tested environment) unless a Listing specifies `b_size`. It preserves query criteria, limit and sorting; transforms path depth and boolean sort order; and computes `b_start` for the active page.

Pagination follows Volto's `findBlocks()` and `slugify()` conventions. A single paginated Listing/Search block uses the `page` URL parameter; multiple blocks use block-specific keys, including nested Listings. The add-on respects the host application's `settings.querystringSearchGet` for GET or POST requests.

## Validation

Manually validated in the test environment:

- Top-level and nested Grid Listing detection and component-only refresh.
- Independent Listing Redux subrequests.
- Baseline handling and retry after a failed surgical refresh.
- Navigation during a pending Redux refresh without observed disruption.
- Scroll restoration after a surgical refresh of a long Listing.
- Visibility-aware polling, failure backoff and recovery.
- Query equivalence for tested Listings, pagination, GET/POST modes and content change detection.

Before deployment, test both `component` (default) and `page` modes with the consuming application's configuration.

## Limitations

- Component mode may briefly show Volto's loading state because its querystring reducer clears items during pending requests. The exact visual effect depends on the Listing variation.
- Redux refresh requests are not directly cancelled by the add-on's polling `AbortController`.
- Scroll restoration preserves numeric offset rather than anchoring a specific item.
- Nested discovery supports standard `blocks` / `blocks_layout` containers; other container formats may require adaptation.
- Empty-query Listings are skipped.
- Query results depend on visitor permissions. Anonymous-user and additional Volto-version testing remain recommended before wider production deployment.
- Automated regression tests are not yet included in this documented validation.

## Version history

- v0.1.0: Homepage auto-refresh.
- v0.2.0: Per-Listing editor settings and polling.
- v0.3.0: Site-wide monitoring.
- v0.4.0: Nested Listing discovery and recursive schema registration.
- v0.5.0: Visibility-aware polling, cancellation and error recovery.
- v0.6.0: Volto-aligned queries, pagination, GET/POST support and reliable change detection.
- v0.7.0: Component-only refresh by default, optional full-page reload, Redux refresh success handling and scroll restoration.

## License

See the repository's license file for applicable terms.

# volto-homepage-autorefresh

Volto 18 add-on for optional, editor-controlled automatic refresh of Listing blocks on the Plone site homepage. When the results of an enabled Listing block change, the browser reloads the entire homepage. Disabled listings are not polled.

Tested in a development environment with Volto 18.7.0, Plone 6.0.14, and plone.restapi 9.9.0. Production deployment has not yet been validated.

## Features

- Adds a **Dynamic updates** fieldset to the standard Volto Listing block editor.
- Editors can enable updates per Listing block and set an interval in seconds.
- Default interval: **60 seconds**. Minimum enforced interval: **10 seconds**.
- Each enabled Listing block is polled independently.
- Detects changes to the returned listing results, including additions, removals, ordering, title, description, and modification timestamp (including body edits when `modified` metadata is returned).
- Reloads the whole homepage when a monitored listing changes; does not update a block in place.
- Polls only while the browser tab is visible. Network failures do not trigger a reload.
- Preserves existing Listing variations, including **Summary**.

## Installation (pnpm workspace)

Place the add-on at:

```text
frontend/packages/volto-homepage-autorefresh/
```

Ensure `frontend/pnpm-workspace.yaml` includes `packages/*`, then from `frontend/` run:

```sh
pnpm install
pnpm add -w volto-homepage-autorefresh@workspace:*
```

Register the add-on in `frontend/volto.config.js`:

```js
const addons = [
  'volto-homepage-autorefresh',
  'volto-sparknet',
];
const theme = '';

module.exports = { addons, theme };
```

Adapt the other add-ons and theme to your project. The package must be resolvable by the frontend build, not merely discoverable by `pnpm --filter`.

For a separate GitHub installation, use a Git dependency or published package with appropriate access to the private repository, and ensure the dependency is available to the frontend application. Workspace-only development dependencies may need adjustment outside the monorepo.

## Activation

**No manual React mount is required in this version.** The add-on's `src/index.js` registers `HomepageAutoRefreshView` as a wrapper around `config.views.defaultView`. The wrapper mounts `HomepageAutoRefresh` while preserving the original page rendering.

The current integration is intended for the Plone site root (`/`) rendered through Volto's default view. Other page-level layouts or content-type-specific views may bypass this wrapper.

## Editor configuration

1. Open the homepage in Volto edit mode.
2. Select a standard **Listing** block.
3. Expand **Dynamic updates**.
4. Enable **Enable dynamic updates**.
5. Set **Update interval (seconds)**, for example `15`, `60`, or `120`.
6. Save the page.

The interval field appears only when the checkbox is enabled. A disabled Listing block is not monitored. Invalid intervals below 10 seconds are clamped to 10 seconds at runtime as a safeguard.

The settings are stored on each Listing block as:

```json
{
  "dynamicUpdateEnabled": true,
  "dynamicUpdateInterval": 15
}
```

Changes to these settings take effect when the homepage is loaded again.

## Configuration

The add-on registers these defaults in `src/index.js`:

```js
config.settings.homepageAutoRefresh = {
  intervalMs: 60000,
  homepagePath: '/',
  apiBasePath: '/++api++',
  ...(config.settings.homepageAutoRefresh || {}),
};
```

`homepagePath` and `apiBasePath` are used by the watcher. `apiBasePath` must be a same-origin browser-accessible route to the Plone REST API. **The per-block `dynamicUpdateInterval` setting controls polling in v0.2.0; `intervalMs` is retained from v0.1.0 and is not the active per-block timer.**

If overriding configuration from another add-on, ensure it loads after `volto-homepage-autorefresh` in `volto.config.js`.

## How it works

1. On the homepage, fetches the Plone site root from `/++api++/`.
2. Reads top-level blocks in `blocks` and `blocks_layout.items`.
3. Selects Listing blocks with `dynamicUpdateEnabled === true` and a valid `querystring.query` array.
4. Uses each block's saved query and sorting options to POST to `/++api++/@querystring-search` at its own interval.
5. Requests `metadata_fields: ['modified']` to detect body-content edits in addition to changes to the catalog summaries.
6. Establishes an initial fingerprint from the first successful result for each block; subsequent differences cause `window.location.reload()`.

A normal page reload is intentional. If results do not change, the page is not reloaded.

## Testing

1. Create two Listing blocks on the homepage, such as News and Events.
2. Enable dynamic updates for both, with different intervals (for example 15 and 60 seconds).
3. Open the homepage in a visible browser tab and inspect **DevTools > Network > Fetch/XHR** for `@querystring-search` calls.
4. Confirm each enabled block is polled at its configured frequency.
5. In another session, publish an item that matches one of the queries; confirm the homepage reloads after the next successful changed-result check.
6. Edit the body of a listed News Item; confirm the `modified` field changes in the search response and that the homepage reloads.
7. Disable both blocks, save, and reload the homepage; confirm the watcher makes no listing polling requests.
8. Repeat with an anonymous visitor and with the tab hidden.

## Limitations

- Currently monitors **only top-level Listing blocks on the Plone site root**. Nested listings and other pages are not supported by the existing watcher.
- The wrapper targets the **default page view**. A custom page layout or content-type view may require additional integration.
- A change triggers a **full-page reload**, not an in-place block update.
- Catalog responses and cache policies affect change detection. `modified` must be returned by `@querystring-search`; this was verified in the test environment after adding `metadata_fields: ['modified']`.
- The watcher monitors results visible to the current authenticated or anonymous visitor. Private content is not necessarily visible to anonymous visitors.
- Editors' changes to block polling settings are picked up on the next page load, not live while the page remains open.
- If multiple enabled blocks are present, each creates its own polling requests. Use sensible intervals to avoid unnecessary backend load.
- Production cache behavior, reverse proxies, permissions, and add-on interactions should be validated before deployment.

## Development

The original homepage-wide polling implementation is preserved in Git as `v0.1.0`. Per-block editor settings and independent polling are being developed as v0.2.0. Keep temporary debugging `console.log` statements out of release builds; retain warnings for failed API requests.
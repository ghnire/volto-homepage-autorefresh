# volto-homepage-autorefresh

Editor-controlled, per-Listing-block dynamic updates for Volto 18. When the results of an enabled Listing block change, the browser reloads the **current page**. This v0.3.0 development version extends the v0.2.0 homepage implementation to other pages.

Tested with Volto 18.7.0, Plone 6.0.14 and plone.restapi 9.9.0 in a Cookieplone test environment. Not yet production validated.

## Features

- Adds a **Dynamic updates** fieldset to the standard Volto Listing block editor.
- Per-block **Enable dynamic updates** checkbox, disabled by default.
- Per-block **Update interval (seconds)**, shown when enabled; default 60 seconds, minimum 10 seconds (enforced at runtime).
- Independent polling for enabled Listing blocks, including on non-root pages.
- Requests `modified` metadata to detect edits to listed content as well as changes to titles, descriptions, membership and ordering.
- Full page reload only when a monitored result changes.
- Skips polling when the tab is hidden or the visitor is on an edit/add route.
- Retains standard Listing variations such as Summary.

## Installation

For a local Cookieplone/pnpm workspace, place the add-on at:

```text
frontend/packages/volto-homepage-autorefresh/
```

Ensure `frontend/pnpm-workspace.yaml` includes `packages/*`. From `frontend/`, run:

```sh
pnpm install
pnpm add -w volto-homepage-autorefresh@workspace:*
```

Register the package in `frontend/volto.config.js`, keeping your existing add-ons and theme:

```js
const addons = [
  'volto-homepage-autorefresh',
  'volto-sparknet',
];
const theme = '';
module.exports = { addons, theme };
```

Adjust the list and theme for your project. The package must be resolvable by the frontend build, not only visible to `pnpm --filter`.

For a private GitHub installation, configure Git authentication and install the repository as a dependency of the frontend application. `workspace:*` development dependencies may need adaptation outside the monorepo.

## Activation

No manual React mount is required. `src/index.js` registers `HomepageAutoRefreshView` wrappers around the default, layout and content-type views in `config.views`. The wrapper passes the rendered page's `content` to `HomepageAutoRefresh` while preserving the original view.

Custom views registered after this add-on may bypass the wrapper; check add-on order if necessary.

## Editor settings

1. Edit a page containing a standard Listing block.
2. Select the Listing block and expand **Dynamic updates**.
3. Check **Enable dynamic updates**.
4. Set **Update interval (seconds)**, for example `15` or `60`.
5. Save the page and reload it to activate the settings.

The saved block data includes:

```json
{
  "dynamicUpdateEnabled": true,
  "dynamicUpdateInterval": 15
}
```

Disabled blocks are not polled. The runtime clamps intervals below 10 seconds to 10 seconds.

**Important:** Configure at least one actual search criterion under **Criteria**. An enabled Listing block without a nonempty `querystring.query` is skipped. Sending an empty query produced `BadRequest: No query supplied` with plone.restapi 9.9.0.

## Configuration

The watcher uses the add-on setting `apiBasePath`, defaulting to `/++api++`, which must be a same-origin route to Plone's REST API:

```js
config.settings.homepageAutoRefresh = {
  apiBasePath: '/++api++',
  ...(config.settings.homepageAutoRefresh || {}),
};
```

Polling frequency is controlled by each block's `dynamicUpdateInterval`, not by the legacy global `intervalMs`. The former `homepagePath` restriction no longer applies.

## How it works

1. Volto supplies the current page content through the view wrapper; no separate homepage-content request is required.
2. The watcher finds **top-level** Listing blocks in `content.blocks` / `content.blocks_layout.items` that have `dynamicUpdateEnabled === true` and a nonempty `querystring.query`.
3. Each enabled block gets its own timer, clamped to at least 10 seconds.
4. Each timer POSTs the block's query, sorting and result limit to the **current page's** `@querystring-search` endpoint, such as `/++api++/news/@querystring-search`.
5. The request includes `metadata_fields: ['modified']`. The first successful response establishes a fingerprint; a later change triggers `window.location.reload()`.
6. When the visitor navigates away, the component cleans up the previous page's timers.

Polling is not an unconditional reload. If results stay the same, the page stays open.

## Testing

1. Add two Listing blocks with nonempty criteria to a page and enable dynamic updates with different intervals, for example 15 and 60 seconds.
2. In browser DevTools, open **Network > Fetch/XHR** and filter for `@querystring-search`; verify the polling frequency.
3. Publish a matching News Item or Event in another session; verify the current page reloads after a changed-result poll.
4. Edit the body of a listed News Item; verify the response includes `modified` and the page reloads.
5. Disable dynamic updates, save, reload, and confirm polling stops.
6. Repeat on a non-root page, such as `/news`, then navigate between pages and verify timers switch to the active page.
7. Test with an anonymous visitor and with the tab hidden.

## Limitations

- **Only top-level Listing blocks** are discovered. Nested listings inside grids, columns, or other containers are not yet supported.
- **Empty or missing query criteria are not supported** and the watcher skips those blocks rather than sending invalid or unrestricted queries.
- Search requests use the current page as their context. Verify relative-path criteria return the same results as Volto's native Listing block on non-root pages.
- The watcher reloads the **whole page**, not an individual block.
- Coverage depends on the view registries wrapped when the add-on is initialized; custom view registration order matters.
- API permissions and caching affect the returned results. Private items visible to administrators may not be visible to anonymous visitors.
- Configuration changes take effect on the next page load. Multiple enabled blocks increase backend request volume.

## Version history

- **v0.1.0:** Initial homepage-wide Listing block polling.
- **v0.2.0:** Editor-controlled per-block polling and modification detection.
- **v0.3.0 (development):** Site-wide support for standard top-level Listing blocks with explicit criteria.

Remove temporary diagnostic `console.log()` calls before release; retain useful warnings for failed API requests.

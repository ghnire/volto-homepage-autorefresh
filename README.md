# volto-homepage-autorefresh

Editor-controlled dynamic refresh for **standard Volto Listing blocks**, including Listing blocks nested inside Volto Grid blocks. When the results of an enabled Listing block change, the browser reloads the current page. Listings with dynamic updates disabled are not polled.

**Version:** 0.4.0  
**Development environment:** Volto 18.7.0, Plone 6.0.14, plone.restapi 9.9.0, pnpm 9  
**Status:** Tested in the Sparknet development environment; validate production permissions, caching, and custom container integrations before deployment.

## Features

- **Per-block opt-in:** Editors enable dynamic updates on individual Listing blocks.
- **Independent intervals:** Each enabled block has its own interval in seconds; default **60**, minimum **10** (also clamped at runtime).
- **Nested discovery:** Supports top-level Listing blocks and nested Listing blocks in containers using Volto's `blocks` and `blocks_layout.items` structure, including the standard `gridBlock`.
- **Nested editor settings:** Recursively registers the Listing schema enhancer in existing nested `blocksConfig` registries, including Grid's cloned configuration.
- **Idempotent schema:** The Dynamic updates fieldset is not duplicated if enhancement runs more than once.
- **Change detection:** Compares the returned listing results, including item IDs, titles, descriptions, selected dates, and requested `modified` metadata. This can detect body-content edits even when the summary is unchanged.
- **Change-triggered reload:** Reloads the **entire current page** only when a monitored result changes. It does not update individual blocks in place.
- **Browser safeguards:** Pauses polling in hidden tabs, stops timers on navigation/unmount, and avoids polling on edit/add routes. API failures are logged without forcing a reload.
- **Compatible with Listing variations:** Does not replace the standard Summary or other Listing presentations.

## Installation

For a Cookieplone pnpm workspace, put the add-on at:

```text
frontend/packages/volto-homepage-autorefresh/
```

Ensure `frontend/pnpm-workspace.yaml` includes `packages/*`. From `frontend/`:

```sh
pnpm install
pnpm add -w volto-homepage-autorefresh@workspace:*
```

Register it in `frontend/volto.config.js`. For example:

```js
const addons = [
  'volto-sparknet',
  'volto-homepage-autorefresh',
];
const theme = '';

module.exports = { addons, theme };
```

Keep your project's existing add-ons and theme. **Load this add-on after add-ons that register additional nested block configurations** so the recursive schema registration can find them. The package must be resolvable by the frontend build, not merely listed by `pnpm --filter`.

For a private GitHub repository, configure Git authentication and install the package as a frontend dependency. Workspace-only development dependencies may need adjustment if installing outside the monorepo.

## Activation

No manual React mount is required. `src/index.js` wraps Volto's registered default, layout, and content-type views with `HomepageAutoRefreshView`. The wrapper passes the **current page content** into `HomepageAutoRefresh` while preserving the original view.

Custom views registered later in the configuration pipeline may bypass the wrapper; check add-on order if necessary.

## Editor settings

1. Edit a page containing a standard Listing block, either directly on the page or inside a Grid.
2. Select the **Listing** block, then expand **Dynamic updates** in its sidebar.
3. Enable **Enable dynamic updates**.
4. Set **Update interval (seconds)**, for example `15`, `30`, or `120`.
5. Ensure the Listing has at least one criterion under **Criteria**.
6. Save and reload the page to activate the settings.

The saved Listing block data includes fields such as:

```json
{
  "@type": "listing",
  "dynamicUpdateEnabled": true,
  "dynamicUpdateInterval": 15,
  "querystring": {
    "query": [
      {
        "i": "portal_type",
        "o": "plone.app.querystring.operation.selection.any",
        "v": ["News Item"]
      }
    ]
  }
}
```

The interval field appears only when dynamic updates are enabled. Disabled blocks are not polled. Invalid intervals below 10 seconds are clamped to 10 seconds at runtime.

**A nonempty query is required.** Enabled listings with missing or empty `querystring.query` are skipped. An empty query caused `BadRequest: No query supplied` in the tested plone.restapi 9.9.0 environment.

## Configuration

The add-on uses `config.settings.homepageAutoRefresh.apiBasePath`, defaulting to `/++api++`:

```js
config.settings.homepageAutoRefresh = {
  apiBasePath: '/++api++',
  ...(config.settings.homepageAutoRefresh || {}),
};
```

`apiBasePath` must be a same-origin, browser-accessible route to the Plone REST API. Polling frequency is controlled by each block's `dynamicUpdateInterval`; the legacy global `intervalMs` and `homepagePath` restriction are no longer used by the site-wide watcher.

## How it works

1. Volto supplies the currently rendered page's content to the watcher.
2. `getDynamicListings()` traverses the page's `blocks` and `blocks_layout.items` recursively. Nested containers using the same structure are inspected, with cycle protection and path-based identifiers for nested blocks.
3. Only Listing blocks with `dynamicUpdateEnabled === true` and a nonempty `querystring.query` are selected.
4. Each selected block gets an independent polling timer, never faster than once every 10 seconds.
5. Polling POSTs the saved Listing query and sorting options to the **current page's** `@querystring-search` endpoint, such as `/++api++/news/@querystring-search`, with `metadata_fields: ['modified']`.
6. The first successful result establishes a fingerprint. If a subsequent result differs, the browser reloads the current page.
7. Navigating to another page cleans up the old page's timers and starts monitoring enabled listings on the new page.

### Schema registration in nested containers

The standard Volto `gridBlock` creates its own cloned `blocksConfig`. Enhancing only the global `config.blocks.blocksConfig.listing` does not update that clone.

`src/registerListingSchema.js` recursively visits existing block configuration registries and enhances each Listing configuration. A `WeakSet` avoids wrapping the same configuration object twice. `src/ListingAutoRefreshSchema.js` also checks for an existing `dynamicUpdates` fieldset so the schema is safe to enhance repeatedly.

This does not modify Volto core. It discovers configurations available **when the add-on initializes**; add-ons loaded afterward may require a load-order change.

## Testing

### Top-level and nested polling

1. On a test page, create one top-level Listing and one Listing inside a standard Grid.
2. Give both nonempty criteria and enable dynamic updates.
3. Set different intervals, such as **30 seconds** for the top-level Listing and **15 seconds** for the nested Listing.
4. Save and reload. In browser DevTools, filter **Network > Fetch/XHR** for `@querystring-search`.
5. Confirm both independent polling schedules and that the console reports both monitored listings.
6. Modify a listed News Item's body in another session. Confirm that `modified` changes in the search response and that the page reloads after a changed-result poll.
7. Disable both blocks, save, reload, and confirm watcher polling stops.

### Schema idempotency

1. Edit a top-level Listing and a Listing inside a Grid.
2. Confirm **Dynamic updates** appears **once** in each sidebar.
3. Enable the checkbox, set an interval, save, reload, and reopen the editor.
4. Confirm the checkbox and interval persist and the interval field still appears when enabled.

### Navigation and visitor context

- Navigate between the homepage and a non-root page containing enabled listings. Verify the old page's timers stop.
- Test with an anonymous visitor and with the browser tab hidden.
- Confirm relative-path query criteria return the same items as Volto's native Listing block on each page.

## Limitations

- Recursive discovery supports containers with `blocks` and `blocks_layout.items`, including standard Volto Grid. Third-party containers using different formats may require adapters.
- Standard Grid's `allowedBlocks` may prevent inserting another Grid inside it through the editor; multi-level traversal is implemented but not necessarily editable through the default UI.
- Empty or missing Listing criteria are skipped; no unrestricted fallback query is sent.
- The watcher reloads the **whole page**, not an individual Listing block.
- The view wrappers and recursive schema registration depend on the configuration available at add-on initialization. Load order matters for other add-ons.
- Permissions, proxy/cache behavior, and query context can affect the returned results. Private items visible to administrators may not be visible to anonymous visitors.
- Editor setting changes take effect after reloading the page. Many enabled listings or very short intervals increase backend load.

## Version history

- **v0.1.0:** Homepage-wide Listing block polling.
- **v0.2.0:** Editor-controlled per-block polling, independent intervals, and modification detection.
- **v0.3.0:** Site-wide polling for standard top-level Listing blocks with explicit criteria.
- **v0.4.0:** Recursive nested Listing discovery, support for Grid's nested editor schema, recursive schema registration, and idempotency protection.

Before release, remove temporary diagnostic `console.log()` calls while retaining useful warnings for failed API requests.

# Volto Homepage Auto Refresh

A reusable frontend add-on for Plone 6 and Volto 18 that monitors enabled Listing blocks for changes and refreshes their displayed results automatically.

## Release 0.7.1

Version 0.7.1 adds support for Listing blocks nested inside `@eeacms/volto-columns-block` (block type `columnsBlock`), while retaining support for ordinary Listings and Volto Grid blocks. The Columns add-on is optional: install it in the consuming Volto application only if that application uses Columns.

## Features

- Works on any page containing an enabled Listing block, not only the homepage.
- Per-Listing **Dynamic updates** checkbox and configurable polling interval (minimum 10 seconds; default 60 seconds).
- Discovers Listings directly on the page, inside standard Grid containers, and inside supported Columns containers.
- Component refresh is the default: update the affected Listing without reloading the whole page.
- Optional full-page reload mode.
- Preserves scroll position during component refresh.
- Handles Listing query criteria and pagination, and uses the existing Volto Redux request flow.
- Pauses polling when the page is hidden and resumes when visible.
- Uses a successful response as the comparison baseline, with failure recovery/backoff.

## Compatibility

- Plone 6.0.14 and Volto 18.7.0 are the tested project versions.
- Standard Volto Listing blocks, including the Summary variation.
- Nested Listings in standard Volto Grid blocks.
- Nested Listings in `@eeacms/volto-columns-block`.

Columns stores its column hierarchy under `block.data.blocks` and `block.data.blocks_layout`, whereas standard Grid containers expose `blocks` and `blocks_layout` directly. Version 0.7.1 traverses both shapes. Other third-party container formats are not automatically guaranteed to work.

## Installation from a release archive

Copy `volto-homepage-autorefresh-0.7.1.tgz` into your frontend project, then run from its workspace root:

```bash
pnpm add -w ./volto-homepage-autorefresh-0.7.1.tgz
```

Register the exact npm package name in your project's existing `volto.config.js` add-ons array:

```javascript
'volto-homepage-autorefresh',
```

Preserve your existing add-ons. Rebuild/restart the frontend using your project's deployment procedure.

To verify the installed package:

```bash
pnpm list volto-homepage-autorefresh --depth 0
node -p "require('volto-homepage-autorefresh/package.json').version"
```

Expected version: `0.7.1`.

### Optional Columns block dependency

If your site uses the EEACMS Columns block, install and register `@eeacms/volto-columns-block` in that site's frontend separately. It is **not** a required runtime dependency of `volto-homepage-autorefresh`.

```bash
pnpm add -w @eeacms/volto-columns-block
```

Ensure the consuming project's `volto.config.js` registers the Columns add-on as well as `volto-homepage-autorefresh`. Match the Columns version already used by your target site when testing compatibility.

## Usage

1. Edit a page containing a Listing block, either directly or inside a supported container.
2. Open the Listing's **Dynamic updates** settings.
3. Enable automatic updates and set the polling interval (at least 10 seconds).
4. Configure a nonempty Listing query and save the page.
5. View the page and change an item matching the query to test updates.

The add-on polls for changes to the Listing results. The default component mode updates the Listing rather than navigating or reloading the whole page.

## Refresh mode configuration

The default mode is `component`. To opt into a full-page refresh, configure the setting in your Volto application:

```javascript
config.settings.homepageAutoRefresh = {
  apiBasePath: '/++api++',
  refreshMode: 'page',
  ...(config.settings.homepageAutoRefresh || {}),
};
```

Set `refreshMode: 'component'` for the default surgical refresh behavior. Ensure configuration assignment order matches your application's intended overrides.

## Validation checklist

- Enable dynamic updates on a top-level Listing and confirm polling requests in DevTools Network, Fetch/XHR (filter: `@querystring-search`).
- Repeat for a Listing nested in a standard Grid block.
- Repeat for a Listing nested inside an EEACMS Columns block.
- Modify a matching News Item or Event and confirm the Listing updates at the next interval.
- Confirm no full-page reload in component mode and that scroll position remains stable.
- Test multiple Listings with independent intervals and pagination.
- Verify the behavior after building the installable `.tgz`, not only from linked development source.

## Notes and limitations

- A nonempty query is required to monitor a Listing.
- Change detection concerns the active Listing result window; changes outside that window may not trigger an immediate visible update.
- Other custom containers may need additional traversal support.
- Automated test coverage is not yet claimed for this release; verify behavior in your target Volto application.
- This is a frontend add-on; no separate Python backend package is required.

## Version history

- **0.7.1**: Discover and refresh Listings nested in EEACMS Columns blocks (`block.data` container structure); keep the Columns package optional.
- **0.7.0**: First packaged release; component-level refresh by default with optional page reload, nested Grid support, polling and scroll preservation.
- **0.4.0**: Nested Listing discovery in standard Grid blocks and recursive schema registration.
- **0.3.0**: Expanded from homepage-only to all pages.
- **0.2.0**: Per-Listing enable setting and configurable interval.
- **0.1.0**: Initial homepage polling.

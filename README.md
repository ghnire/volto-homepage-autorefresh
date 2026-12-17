# volto-homepage-autorefresh

Experimental, source-distributed Volto 18 add-on for Sparknet. Checks the results of Listing blocks on the homepage every 60 seconds and reloads the page if the visible result fingerprint changes.

## Installation

Copy this directory into your Volto workspace, or publish it to GitHub. From the Volto project:

```sh
pnpm add ./path/to/volto-homepage-autorefresh
```

For a published GitHub repository, use `pnpm add github:YOUR_ACCOUNT/volto-homepage-autorefresh`.

Add `volto-homepage-autorefresh` to the `addons` array in your Volto project's `package.json` and rebuild the frontend.

## Required mount

Registering the add-on loads its configuration, **but does not automatically mount its React watcher**. In your project's existing top-level component that is **inside React Router**, add:

```jsx
import { HomepageAutoRefresh } from 'volto-homepage-autorefresh';

// Inside the component's returned JSX, once:
<HomepageAutoRefresh />
```

Do not mount it inside every Listing block. The correct integration point depends on your existing Volto app's layout/customization. This avoids shadowing or replacing a core Volto component.

## Configuration

In your project's configuration pipeline, after add-ons are applied:

```js
config.settings.homepageAutoRefresh = {
  ...config.settings.homepageAutoRefresh,
  intervalMs: 60000,
  homepagePath: '/',
  apiBasePath: '/++api++',
};
```

`apiBasePath` must be a same-origin browser-accessible path to the Plone REST API. Change it if your reverse proxy uses a different route.

## Behavior and limitations

- On the homepage, reads the root Plone content and discovers top-level Listing blocks with `query` arrays.
- Sends each block's query, sorting, and result limit to `@querystring-search` using POST.
- Compares IDs, titles, summaries, and selected dates from the returned catalog brains.
- The first successful response establishes the baseline. Subsequent changes trigger a full browser reload.
- Checks only visible tabs and skips obvious editing routes/toolbars.
- Does not poll other routes. Network failures are logged, not treated as changes.
- Assumes the homepage is the Plone site root and the Listing blocks are top-level. Nested listings, custom listing types, and nonstandard query fields require adaptation.
- **Important:** Query results may not contain modification metadata for every item. Edits that do not change returned catalog fields may not trigger a refresh.
- This is an initial implementation, not yet validated against your deployed Sparknet configuration. Confirm that `@querystring-search` returns the same items/order as your two listings before deploying to production.
- Backend caching, reverse proxy caching, or authenticated-only APIs can affect behavior.

## Test

1. Open the homepage in a normal browser tab and keep it visible.
2. In another session, publish a News Item that should enter the listing.
3. Confirm the browser reloads after the next successful poll (normally within 60 seconds).
4. Repeat with an Event; then test editing and an inactive tab.
5. Inspect browser DevTools Network for `@querystring-search` requests and Console for failures.

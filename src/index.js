import HomepageAutoRefreshView from './HomepageAutoRefreshView';
import ListingAutoRefreshSchema from './ListingAutoRefreshSchema';
import registerListingSchema from './registerListingSchema';

export { default as HomepageAutoRefresh } from './HomepageAutoRefresh';

export default function applyConfig(config) {
  // Default configuration
  config.settings.homepageAutoRefresh = {
    intervalMs: 60000,
    homepagePath: '/',
    apiBasePath: '/++api++',
    refreshMode: 'component',
    ...(config.settings.homepageAutoRefresh || {}),
  };

  registerListingSchema(config.blocks.blocksConfig);

  // Reuse wrappers for views referenced by multiple registries.
  const wrappedViews = new WeakMap();

  const wrapView = (View) => {
    if (!View) return View;

    if (!wrappedViews.has(View)) {
      wrappedViews.set(View, HomepageAutoRefreshView(View));
    }

    return wrappedViews.get(View);
  };

  // Default page view
  config.views.defaultView = wrapView(config.views.defaultView);

  // Explicit page layouts
  Object.keys(config.views.layoutViews || {}).forEach((name) => {
    config.views.layoutViews[name] = wrapView(config.views.layoutViews[name]);
  });

  // Content-type-specific views
  Object.keys(config.views.contentTypesViews || {}).forEach((name) => {
    config.views.contentTypesViews[name] = wrapView(
      config.views.contentTypesViews[name],
    );
  });

  return config;
}

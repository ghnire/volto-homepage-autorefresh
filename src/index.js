import HomepageAutoRefreshView from './HomepageAutoRefreshView';
import ListingAutoRefreshSchema from './ListingAutoRefreshSchema';

export { default as HomepageAutoRefresh } from './HomepageAutoRefresh';

export default function applyConfig(config) {
  // Default configuration
  config.settings.homepageAutoRefresh = {
    intervalMs: 60000,
    homepagePath: '/',
    apiBasePath: '/++api++',
    ...(config.settings.homepageAutoRefresh || {}),
  };

  // Extend the standard Volto Listing block schema
  const listingConfig = config.blocks.blocksConfig.listing;

  if (listingConfig) {
    // Preserve any existing schema enhancer
    const originalSchemaEnhancer = listingConfig.schemaEnhancer;

    listingConfig.schemaEnhancer = (args) => {
      const schema = originalSchemaEnhancer
        ? originalSchemaEnhancer(args)
        : args.schema;

      return ListingAutoRefreshSchema({
        ...args,
        schema,
      });
    };
  }

  // Preserve the working homepage view wrapper
  config.views.defaultView = HomepageAutoRefreshView(config.views.defaultView);

  return config;
}

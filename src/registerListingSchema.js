import ListingAutoRefreshSchema from './ListingAutoRefreshSchema';

const enhancedConfigs = new WeakSet();

export default function registerListingSchema(blocksConfig) {
  const visited = new WeakSet();

  function traverse(configurations) {
    if (
      !configurations ||
      typeof configurations !== 'object' ||
      visited.has(configurations)
    ) {
      return;
    }

    visited.add(configurations);

    Object.entries(configurations).forEach(([blockType, blockConfig]) => {
      if (!blockConfig || typeof blockConfig !== 'object') {
        return;
      }

      if (blockType === 'listing' && !enhancedConfigs.has(blockConfig)) {
        const originalSchemaEnhancer = blockConfig.schemaEnhancer;

        blockConfig.schemaEnhancer = (args) => {
          const schema = originalSchemaEnhancer
            ? originalSchemaEnhancer(args)
            : args.schema;

          return ListingAutoRefreshSchema({
            ...args,
            schema,
          });
        };

        enhancedConfigs.add(blockConfig);
      }

      // Inspect nested block configurations.
      if (blockConfig.blocksConfig) {
        traverse(blockConfig.blocksConfig);
      }
    });
  }

  traverse(blocksConfig);
}

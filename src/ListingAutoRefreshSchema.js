export default function ListingAutoRefreshSchema({ schema, formData }) {
  const enhancedSchema = {
    ...schema,
    properties: {
      ...schema.properties,
    },
    fieldsets: schema.fieldsets.map((fieldset) => ({
      ...fieldset,
      fields: [...fieldset.fields],
    })),
  };

  enhancedSchema.properties.dynamicUpdateEnabled = {
    title: 'Enable dynamic updates',
    description: 'Automatically check this listing for new or changed content.',
    type: 'boolean',
    default: false,
  };

  enhancedSchema.properties.dynamicUpdateInterval = {
    title: 'Update interval (seconds)',
    description: 'Minimum 10 seconds.',
    type: 'integer',
    default: 60,
    minimum: 10,
  };

  enhancedSchema.fieldsets.push({
    id: 'dynamicUpdates',
    title: 'Dynamic updates',
    fields: [
      'dynamicUpdateEnabled',
      ...(formData?.dynamicUpdateEnabled ? ['dynamicUpdateInterval'] : []),
    ],
  });

  return enhancedSchema;
}

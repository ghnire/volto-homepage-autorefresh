/**
 * Add dynamic-update settings to a Listing block schema.
 *
 * Safe to execute multiple times without creating
 * duplicate fields or fieldsets.
 */
export default function ListingAutoRefreshSchema({ schema, formData }) {
  if (!schema) {
    return schema;
  }

  // Avoid adding the Dynamic updates fieldset twice.
  if (schema.fieldsets?.some((fieldset) => fieldset.id === 'dynamicUpdates')) {
    return schema;
  }

  const enhancedSchema = {
    ...schema,

    properties: {
      ...schema.properties,

      dynamicUpdateEnabled: {
        title: 'Enable dynamic updates',
        description:
          'Automatically check this listing for new or changed content.',
        type: 'boolean',
        default: false,
      },

      dynamicUpdateInterval: {
        title: 'Update interval (seconds)',
        description: 'How often to check for changes. Minimum 10 seconds.',
        type: 'integer',
        default: 60,
        minimum: 10,
      },
    },

    fieldsets: [
      ...(schema.fieldsets || []).map((fieldset) => ({
        ...fieldset,
        fields: [...fieldset.fields],
      })),

      {
        id: 'dynamicUpdates',
        title: 'Dynamic updates',
        fields: [
          'dynamicUpdateEnabled',
          ...(formData?.dynamicUpdateEnabled ? ['dynamicUpdateInterval'] : []),
        ],
      },
    ],
  };

  return enhancedSchema;
}

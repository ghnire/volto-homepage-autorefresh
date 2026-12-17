import React from 'react';
import HomepageAutoRefresh from './HomepageAutoRefresh';

/**
 * Wraps an existing Volto view with homepage auto-refresh.
 *
 * The original view is preserved and rendered normally.
 */
const HomepageAutoRefreshView = (OriginalView) => {
  const WrappedView = (props) => {
    if (typeof window !== 'undefined') {
      console.log('[HomepageAutoRefresh] View wrapper mounted');
    }

    return (
      <>
        <HomepageAutoRefresh />
        <OriginalView {...props} />
      </>
    );
  };

  WrappedView.displayName = `HomepageAutoRefreshView(${
    OriginalView.displayName || OriginalView.name || 'View'
  })`;

  return WrappedView;
};

export default HomepageAutoRefreshView;

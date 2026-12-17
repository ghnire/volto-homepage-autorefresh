import React from 'react';
import HomepageAutoRefresh from './HomepageAutoRefresh';

/**
 * Wraps a Volto page view with Listing block auto-refresh.
 * Preserves the original view and all its props.
 */
const HomepageAutoRefreshView = (OriginalView) => {
  const WrappedView = (props) => {
    return (
      <>
        <HomepageAutoRefresh content={props.content} />
        <OriginalView {...props} />
      </>
    );
  };

  WrappedView.displayName = `AutoRefreshView(${
    OriginalView.displayName || OriginalView.name || 'View'
  })`;

  return WrappedView;
};

export default HomepageAutoRefreshView;

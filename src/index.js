import HomepageAutoRefreshView from './HomepageAutoRefreshView';

export { default as HomepageAutoRefresh } from './HomepageAutoRefresh';

export default function applyConfig(config) {
  console.log('[HomepageAutoRefresh] applyConfig executed');
  config.settings.homepageAutoRefresh = {
    intervalMs: 60000,
    homepagePath: '/',
    apiBasePath: '/++api++',
    ...(config.settings.homepageAutoRefresh || {}),
  };

  // Wrap Volto's default page view
  config.views.defaultView = HomepageAutoRefreshView(config.views.defaultView);

  return config;
}

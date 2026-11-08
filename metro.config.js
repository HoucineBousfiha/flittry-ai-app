// Learn more: https://docs.expo.dev/guides/customizing-metro
const { getSentryExpoConfig } = require("@sentry/react-native/metro");

const config = getSentryExpoConfig(__dirname, {
  // Capture render errors caught by Expo Router's per-route ErrorBoundary.
  autoWrapExpoRouterErrorBoundary: true,
  // iPhone-only app: leave out the web Replay and Feedback bundles.
  includeWebReplay: false,
  includeWebFeedback: false,
});

module.exports = config;

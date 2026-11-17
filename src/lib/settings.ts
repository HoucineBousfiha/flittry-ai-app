/**
 * iOS `Settings` (NSUserDefaults): small values read synchronously at startup (language, theme,
 * onboarding progress…). On the iPhone this is React Native's own `Settings`; the web version
 * (`settings.web.ts`) only exists so Expo can render the web pages on the server while exporting
 * the API (the app itself is iPhone only).
 */
export { Settings } from 'react-native';

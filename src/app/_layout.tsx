import { BalooBhaijaan2_500Medium } from '@expo-google-fonts/baloo-bhaijaan-2/500Medium';
import { BalooBhaijaan2_600SemiBold } from '@expo-google-fonts/baloo-bhaijaan-2/600SemiBold';
import { BalooBhaijaan2_700Bold } from '@expo-google-fonts/baloo-bhaijaan-2/700Bold';
import { Fredoka_500Medium, Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Nunito_500Medium, Nunito_600SemiBold, Nunito_700Bold } from '@expo-google-fonts/nunito';
import { Tajawal_500Medium } from '@expo-google-fonts/tajawal/500Medium';
import { Tajawal_700Bold } from '@expo-google-fonts/tajawal/700Bold';
import { Tajawal_800ExtraBold } from '@expo-google-fonts/tajawal/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { preloadOnboardingImages } from '@/components/onboarding/preloadImages';
import { SplashVideo } from '@/components/SplashVideo';
import { UpdateRequired } from '@/components/UpdateRequired';
import { isArabicLaunch } from '@/i18n';
import { startAppGate, useAppGate } from '@/lib/appGate';
import { applySavedAppearance } from '@/lib/appearance';
import { scheduleSync, startAiConsentSync, syncWithBackend } from '@/lib/backend';
import { startKeyboardSync } from '@/lib/keyboard';
import { useNotificationSetup } from '@/lib/notifications';
import { NO_SWIPE_BACK } from '@/lib/noSwipeBack';
import { AuthProvider } from '@/lib/auth';
import { startPlanSync } from '@/lib/purchases';
import { initSentry, Sentry } from '@/lib/sentry';

initSentry();
applySavedAppearance();

// Keep the native launch color up until the splash video shows its first frame.
SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 200, fade: true });

const LATIN_FONT_FILES = { Fredoka_500Medium, Fredoka_600SemiBold, Fredoka_700Bold, Nunito_500Medium, Nunito_600SemiBold, Nunito_700Bold };
const ARABIC_FONT_FILES = { BalooBhaijaan2_500Medium, BalooBhaijaan2_600SemiBold, BalooBhaijaan2_700Bold, Tajawal_500Medium, Tajawal_700Bold, Tajawal_800ExtraBold };

function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(isArabicLaunch ? ARABIC_FONT_FILES : LATIN_FONT_FILES);
  const [splashDone, setSplashDone] = useState(false);
  const [imagesReady, setImagesReady] = useState(false);

  // Download the mascots while the splash plays, so screens show them instantly.
  useEffect(() => {
    preloadOnboardingImages().finally(() => setImagesReady(true));
  }, []);
  useNotificationSetup();
  // The silent guest account, and any answers that didn't reach the backend last time.
  useEffect(() => {
    syncWithBackend();
  }, []);
  // The AI consent (Apple 5.1.1(i)): each decision reaches the backend, which checks it.
  useEffect(() => startAiConsentSync(), []);
  // Flittry Plus: the plan, and RevenueCat logged in as this user (again each time the app comes back).
  useEffect(() => startPlanSync(), []);
  // The settings the Flittry keyboard reads (languages, default mood, 18+…), kept up to date.
  // A spice picked in the keyboard goes to the backend too.
  useEffect(() => startKeyboardSync({ onSpiceAdopted: scheduleSync }), []);
  // The server's switches: this build too old to keep working, or the AI paused (src/lib/appGate.ts).
  useEffect(() => startAppGate(), []);
  const { updateRequired } = useAppGate();
  const ready = fontsLoaded || !!fontError;

  return (
    // Root view for native gestures (the persona card ring).
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
      <StatusBar style="auto" />
      {ready && (
        <Stack screenOptions={{ headerShown: false, ...NO_SWIPE_BACK }}>
          {/* The onboarding flow can't be swiped away either. */}
          <Stack.Screen name="onboarding" />
          {/* No animation here: the paywall has already slid away, with Home under it. */}
          <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
          {/* Flittry Plus from inside the app (Settings, a locked tool, the keyboard). */}
          <Stack.Screen name="paywall" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          {/* "Subscription activated" after Settings → Restore purchases (it fades in by itself). */}
          <Stack.Screen name="plus-activated" options={{ presentation: 'fullScreenModal', animation: 'none' }} />
          {/* Chat Memory, how it works: once after Plus starts (unlocked), and from Settings. */}
          <Stack.Screen name="chat-memory" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
        </Stack>
      )}
      {/* Too old for the server: "Please update" over everything. */}
      {ready && updateRequired && <UpdateRequired />}
      {/* Animated splash on top of the app; fades out when the video ends (cold start only). */}
      {!(splashDone && ready && imagesReady) && <SplashVideo onDone={() => setSplashDone(true)} />}
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);

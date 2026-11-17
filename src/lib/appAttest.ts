
import { fetchAttestChallenge, sendAttestation } from '@/lib/backend';
import { Sentry } from '@/lib/sentry';
import { Settings } from '@/lib/settings';

/**
 * App Attest (Apple): proves to the server, once per iPhone, that this is the real Flittry app on a
 * real device, so its free replies can't be taken by a script inventing device keys. The proof is
 * tied to the iPhone's device key, which the keyboard sends too (extensions can't attest themselves).
 *
 * On only when the build has the capability (`EXPO_PUBLIC_APP_ATTEST=true`, see app.config.js) and
 * on a real iPhone (the simulator can't). Never blocks the app: when it can't attest, it tries again
 * at the next launch.
 */
const ENABLED = process.env.EXPO_PUBLIC_APP_ATTEST === 'true';
const DONE_KEY = 'flittry.deviceAttested';

type Integrity = typeof import('@expo/app-integrity');

/** The native module, loaded only when App Attest is on (an older build doesn't have it). */
function integrity(): Integrity | null {
  if (!ENABLED) return null;
  try {
    // Loaded here, not imported: a build without the native module would fail at launch otherwise.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const module = require('@expo/app-integrity') as Integrity;
    return module.isSupported ? module : null;
  } catch {
    return null;
  }
}

let running: Promise<boolean> | null = null;

/**
 * Attests this iPhone if it isn't yet (`force`: again, the server said it isn't verified). True
 * when the server has the proof. Never throws.
 */
export function attestDevice(force = false): Promise<boolean> {
  if (!force && Settings.get(DONE_KEY) === true) return Promise.resolve(true);
  running ??= (async () => {
    const module = integrity();
    if (!module) return false;
    try {
      const challenge = await fetchAttestChallenge();
      if (!challenge) return false;
      // A new App Attest key each time: a key that was refused (or lost in a reinstall) can't be reused.
      const keyId = await module.generateKeyAsync();
      const attestation = await module.attestKeyAsync(keyId, challenge);
      const result = await sendAttestation(keyId, attestation, challenge);
      if (result === 'ok') Settings.set({ [DONE_KEY]: true });
      if (result === 'invalid') Sentry.captureMessage('App Attest refused by the server', { level: 'warning', tags: { area: 'app-attest' } });
      return result === 'ok';
    } catch (error) {
      Sentry.captureException(error, { tags: { area: 'app-attest' } });
      return false;
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

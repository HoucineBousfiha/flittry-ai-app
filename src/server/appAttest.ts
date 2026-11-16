import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { verifyAttestation } from 'node-app-attest';

import { getDb } from './db';
import { serverEnv } from './env';
import { ApiError } from './http';
import { isProduction } from './runtime';
import { attestedDevices } from './schema';

/**
 * App Attest (Apple): the app proves, once per iPhone, that it is the real Flittry app on a real
 * device. Its shared device key (`X-Flittry-Device`, which the keyboard sends too) is then marked as
 * verified, and free replies can require it (`APP_ATTEST_REQUIRED`). So nobody can invent device keys
 * from a script to get endless free replies. The keyboard can't attest (extensions can't use App
 * Attest), but it sends the key the app proved.
 *
 * Flow: `GET /api/attest/challenge` → the app asks Apple to attest a new key with it →
 * `POST /api/attest` checks Apple's answer here → the `device-attested` run saves the iPhone.
 */

/** The app's bundle id, in Apple's attestation (app.json → ios.bundleIdentifier). */
export const BUNDLE_ID = 'com.houcine-expo.flittry-ai-app';
/** How long a challenge can be used. */
const CHALLENGE_MS = 10 * 60_000;

const secret = () => {
  const value = serverEnv().APP_ATTEST_SECRET;
  if (!value) throw new ApiError(503, 'attest_not_configured', 'App Attest is not set up on the server.');
  return value;
};
const sign = (text: string) => createHmac('sha256', secret()).update(text).digest('base64url');

/** Free replies need a verified iPhone (production, once `APP_ATTEST_REQUIRED=true`). */
export const attestRequired = () => serverEnv().APP_ATTEST_REQUIRED === 'true';

/**
 * A one-time challenge for this iPhone: when it was made, some randomness, and a signature that ties
 * it to the device key. Nothing is stored: the signature proves it's ours, the time limits it to 10
 * minutes, and Apple's attestation (one per new key) can't be replayed for another iPhone.
 */
export function makeChallenge(deviceHash: string, now = Date.now()) {
  const body = `${now}.${randomBytes(16).toString('base64url')}`;
  return `${body}.${sign(`${body}.${deviceHash}`)}`;
}

export function checkChallenge(challenge: string, deviceHash: string, now = Date.now()) {
  const [time, random, signature] = challenge.split('.');
  const expected = time && random ? sign(`${time}.${random}.${deviceHash}`) : '';
  const fresh = Number(time) <= now && now - Number(time) < CHALLENGE_MS;
  const ok = !!signature && signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected)) && fresh;
  if (!ok) throw new ApiError(400, 'attest_challenge_invalid', 'The challenge is invalid or too old.');
}

/** Checks Apple's attestation (certificates, app id, challenge). Returns the key's public key. 400 when it fails. */
export function checkAttestation(input: { keyId: string; attestation: string; challenge: string }) {
  const env = serverEnv();
  if (!env.APPLE_TEAM_ID) throw new ApiError(503, 'attest_not_configured', 'APPLE_TEAM_ID is not set.');
  try {
    const { publicKey } = verifyAttestation({
      attestation: Buffer.from(input.attestation, 'base64'),
      challenge: input.challenge,
      keyId: input.keyId,
      bundleIdentifier: BUNDLE_ID,
      teamIdentifier: env.APPLE_TEAM_ID,
      // Development builds' attestations only off the live server (never trusted in production).
      allowDevelopmentEnvironment: env.APP_ATTEST_ALLOW_DEV === 'true' && !isProduction(),
    });
    return publicKey;
  } catch {
    throw new ApiError(400, 'attest_invalid', 'Apple could not confirm this app.');
  }
}

/** Whether Apple vouched for this iPhone's key. */
export async function isAttested(deviceHash: string | null) {
  if (!deviceHash) return false;
  const [row] = await getDb().select({ keyId: attestedDevices.keyId }).from(attestedDevices).where(eq(attestedDevices.deviceHash, deviceHash)).limit(1);
  return !!row;
}

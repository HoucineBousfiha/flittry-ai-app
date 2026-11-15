import { sql } from 'drizzle-orm';
import { boolean, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import type { AiConsentRecord } from '../lib/aiDisclosure';
import type { TextingStyle } from '../lib/answerOptions';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

/**
 * Guests and signed-in users: one row per person. A guest becomes an account when it signs in with
 * Clerk (`clerkUserId` set); an account can also start as a row from Clerk's webhook alone (no
 * device yet, `tokenHash` null). Message content is never stored, in any table.
 */
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** The device token this row was created with (its first device). Other devices: `deviceTokens`. */
  tokenHash: text('token_hash').unique(),
  /** Clerk's user id, once the guest signed in (Apple, Google or email). */
  clerkUserId: text('clerk_user_id').unique(),
  email: text('email'),
  firstName: text('first_name'),
  lastName: text('last_name'),
  imageUrl: text('image_url'),
  /** When Clerk last changed the fields above (from its webhook), to ignore late or repeated events. */
  clerkSyncedAt: timestamp('clerk_synced_at', { withTimezone: true }),
  name: text('name'),
  gender: text('gender'),
  isAdult: boolean('is_adult').notNull().default(false),
  appLanguage: text('app_language').notNull().default('en'),
  writingLanguages: text('writing_languages').array().notNull().default(sql`'{}'::text[]`),
  defaultMood: text('default_mood'),
  persona: text('persona'),
  textingStyle: jsonb('texting_style').$type<TextingStyle>(),
  spiceLevel: text('spice_level').notNull().default('teasing'),
  timeZone: text('time_zone'),
  /**
   * The user's decision about sending their message to the AI provider (App Store 5.1.1(i)):
   * agreed or not, to which disclosure version, when (device clock). Null: never asked. AI
   * requests need `isAiConsentValid` (src/lib/aiDisclosure.ts).
   */
  aiConsent: jsonb('ai_consent').$type<AiConsentRecord>(),
  ...timestamps,
});

export const onboardingAnswers = pgTable('onboarding_answers', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  chats: text('chats').array().notNull(),
  hardest: text('hardest').array().notNull(),
  tricky: text('tricky').notNull(),
  overthinking: integer('overthinking'),
  ...timestamps,
});

/**
 * Moods the user made (signed-in accounts only). The id comes from the app, so saving is safe to
 * repeat. `deletedAt` keeps a deleted mood as a marker, so a late "save" can't bring it back.
 * `locked`: the subscription ended (M8); kept, not deleted.
 */
export const customMoods = pgTable(
  'custom_moods',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Its voice: one of the 5 Flittry moods (the face's collection). */
    mascot: text('mascot').notNull(),
    /** Its face: one of the 96 custom-mood mascots (src/lib/moodFaces.ts); null for older moods. */
    face: text('face'),
    traits: text('traits').array().notNull().default(sql`'{}'::text[]`),
    /** short / medium / long */
    length: text('length'),
    /** none / few / lots */
    emojiUse: text('emoji_use'),
    /** casual / balanced / formal */
    formality: text('formality'),
    /** The user's short note (moderated before the AI uses it, M5). */
    instructions: text('instructions'),
    locked: boolean('locked').notNull().default(false),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index('custom_moods_user_idx').on(table.userId, table.createdAt)],
);

export const dailyUsage = pgTable(
  'daily_usage',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    count: integer('count').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })],
);

/**
 * Free uses per iPhone and day, so deleting one's data (a new guest) or reinstalling doesn't give 3
 * new free replies. Only a hash of the device's random key (kept in its Keychain, never sent to
 * anyone else), the day and a count: nothing that points to a person, so it stays when a user's data
 * is deleted (no link to `users`). Rows older than two days are removed as new ones are counted.
 */
export const deviceUsage = pgTable(
  'device_usage',
  {
    deviceHash: text('device_hash').notNull(),
    day: date('day').notNull(),
    count: integer('count').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.deviceHash, table.day] })],
);

/**
 * Guests created per network address and day (`POST /api/guest`), so a script can't make endless
 * new guests (each with 3 free replies). Only a hash of the address mixed with the day, and a count;
 * rows older than two days are removed.
 */
export const guestCreations = pgTable(
  'guest_creations',
  {
    ipHash: text('ip_hash').notNull(),
    day: date('day').notNull(),
    count: integer('count').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.ipHash, table.day] })],
);

/**
 * iPhones whose key Apple vouched for (App Attest): the real Flittry app on a real device. Only the
 * device key's hash, App Attest's key id and public key (to check later signed requests), and when.
 * No link to a user, like `device_usage`.
 */
export const attestedDevices = pgTable('attested_devices', {
  deviceHash: text('device_hash').primaryKey(),
  keyId: text('key_id').notNull(),
  publicKey: text('public_key').notNull(),
  attestedAt: timestamp('attested_at', { withTimezone: true }).notNull(),
});

/**
 * Onboarding AI calls (the recap and the glow-up) per user and per iPhone and day, so a script with a
 * guest token can't call them in a loop. `key`: `u:<user id>` or `d:<device key hash>`. Rows older
 * than two days are removed as new ones are counted.
 */
export const onboardingAiCalls = pgTable(
  'onboarding_ai_calls',
  {
    key: text('key').notNull(),
    day: date('day').notNull(),
    count: integer('count').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.key, table.day] })],
);

export const subscriptions = pgTable('subscriptions', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  status: text('status').notNull(),
  productId: text('product_id'),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  ...timestamps,
});

export const pushTokens = pgTable('push_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  ...timestamps,
});

/**
 * The notifications inbox: every notification Flittry sends, so the app can list them. The text is
 * Flittry's own (never the user's messages), kept in each app language so the list follows a
 * language change. `readAt` is null until read.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    content: jsonb('content').$type<Record<string, { title: string; body: string }>>().notNull(),
    url: text('url'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('notifications_user_created_idx').on(table.userId, table.createdAt)],
);

/**
 * More devices of an account: a phone signing in to an account that already exists keeps its own
 * guest token, and that token now opens the account (the keyboard keeps working with it).
 */
export const deviceTokens = pgTable('device_tokens', {
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

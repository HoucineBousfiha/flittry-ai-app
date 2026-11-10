import { sql } from 'drizzle-orm';
import { boolean, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import type { TextingStyle } from '../lib/answerOptions';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

/** Guests and, later, signed-in users. Message content is never stored, in any table. */
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull().unique(),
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

export const customMoods = pgTable('custom_moods', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  mascot: text('mascot').notNull(),
  traits: text('traits').array().notNull().default(sql`'{}'::text[]`),
  length: text('length'),
  emojiUse: text('emoji_use'),
  formality: text('formality'),
  instructions: text('instructions'),
  locked: boolean('locked').notNull().default(false),
  ...timestamps,
});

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

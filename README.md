# Flittry

An iPhone keyboard that writes replies in the mood you pick. Expo (SDK 58), Expo Router, Neon + Drizzle.

The living to-do list is `PLAN.md`, and the project rules are in `AGENTS.md`.

## Setup

```bash
npm install
cp .env.example .env   # then fill in the values
npx expo run:ios       # a development build; Expo Go doesn't have the native modules
```

## Commands

```bash
npx tsc --noEmit       # typecheck
npx expo lint          # lint
npm test               # backend tests (in-memory Postgres, never the real database)
npm run db:generate    # write a migration after changing src/server/schema.ts
npm run db:migrate     # apply migrations; dev and prod share one database, so review them first
```

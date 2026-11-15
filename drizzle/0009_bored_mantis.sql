CREATE TABLE "onboarding_ai_calls" (
	"key" text NOT NULL,
	"day" date NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "onboarding_ai_calls_key_day_pk" PRIMARY KEY("key","day")
);

CREATE TABLE "guest_creations" (
	"ip_hash" text NOT NULL,
	"day" date NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "guest_creations_ip_hash_day_pk" PRIMARY KEY("ip_hash","day")
);

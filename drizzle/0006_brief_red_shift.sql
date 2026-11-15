CREATE TABLE "device_usage" (
	"device_hash" text NOT NULL,
	"day" date NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "device_usage_device_hash_day_pk" PRIMARY KEY("device_hash","day")
);

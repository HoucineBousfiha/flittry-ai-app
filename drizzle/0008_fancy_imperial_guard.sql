CREATE TABLE "attested_devices" (
	"device_hash" text PRIMARY KEY NOT NULL,
	"key_id" text NOT NULL,
	"public_key" text NOT NULL,
	"attested_at" timestamp with time zone NOT NULL
);

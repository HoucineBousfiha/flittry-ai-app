ALTER TABLE "custom_moods" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "custom_moods_user_idx" ON "custom_moods" USING btree ("user_id","created_at");
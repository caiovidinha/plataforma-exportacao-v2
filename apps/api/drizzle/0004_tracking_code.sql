ALTER TABLE "shipments" ADD COLUMN "tracking_code" text;--> statement-breakpoint
UPDATE "shipments" SET "tracking_code" = 'AT-' || upper(substr(md5("id"::text || random()::text), 1, 4)) || '-' || upper(substr(md5("id"::text || random()::text), 5, 4)) WHERE "tracking_code" IS NULL;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_tracking_code_unique" UNIQUE("tracking_code");

ALTER TABLE "invoices" ADD COLUMN "origin" text DEFAULT 'REGISTERED' NOT NULL;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "fiscal_status" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "protocol" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "fiscal_message" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "fiscal_data" jsonb;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "document_id" uuid;
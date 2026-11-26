CREATE TABLE "file_blobs" (
	"key" text PRIMARY KEY NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "importer_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_name" text NOT NULL,
	"country" text NOT NULL,
	"tax_id" text,
	"website" text,
	"contact_name" text NOT NULL,
	"contact_role" text,
	"email" text NOT NULL,
	"phone" text,
	"locale" text NOT NULL,
	"products" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"annual_volume" text,
	"destination_port" text,
	"incoterm" text,
	"message" text,
	"consent_at" timestamp with time zone NOT NULL,
	"consent_ip" text,
	"status" text DEFAULT 'NEW' NOT NULL,
	"staff_notes" text,
	"company_id" uuid,
	"handled_by" uuid,
	"handled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "importer_leads" ADD CONSTRAINT "importer_leads_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "importer_leads_status_idx" ON "importer_leads" USING btree ("status");--> statement-breakpoint
CREATE INDEX "importer_leads_email_idx" ON "importer_leads" USING btree ("email");
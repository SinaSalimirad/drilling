CREATE TYPE "public"."member_type" AS ENUM('primary_admin', 'admin', 'member');--> statement-breakpoint
CREATE TYPE "public"."product_meta_data_origin" AS ENUM('foreign', 'local');--> statement-breakpoint
CREATE TYPE "public"."product_unit" AS ENUM('kg', 'lb', 'mt', 'gal', 'l', 'm3', 'bbl', 'bulk', 'drum', 'can', 'sxs', 'bb', 'equipment');--> statement-breakpoint
CREATE TYPE "public"."rig_type" AS ENUM('onshore', 'offshore');--> statement-breakpoint
CREATE TYPE "public"."well_designation" AS ENUM('development', 'gas injection', 'key well', 'appraisal', 'water_injection', 'water_disposal', 'exploration', 'cuttings re-injection', 'workover', 'repairing', 're-entry', 'new leg', 'perforation', 'plugging');--> statement-breakpoint
CREATE TYPE "public"."well_type" AS ENUM('vertical', 'directional');--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"action" text NOT NULL,
	"actor_id" uuid NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_events_version_id_unique" UNIQUE("version_id")
);
--> statement-breakpoint
CREATE TABLE "business_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"operation" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_versions_entity_version_unique" UNIQUE("project_id","entity","entity_id","version")
);
--> statement-breakpoint
CREATE TABLE "edit_locks" (
	"organization_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"lock_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "edit_locks_project_id_entity_entity_id_pk" PRIMARY KEY("project_id","entity","entity_id")
);
--> statement-breakpoint
CREATE TABLE "inventories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"well_id" uuid NOT NULL,
	"project_product_id" uuid NOT NULL,
	"section_id" uuid NOT NULL,
	"operational_date" date NOT NULL,
	"initial" integer DEFAULT 0 NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	"received" integer DEFAULT 0 NOT NULL,
	"returned" integer DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_delete_metadata" CHECK (("inventories"."deleted_at" IS NULL) = ("inventories"."deleted_by" IS NULL)),
	CONSTRAINT "inventory_initial_non_negative" CHECK ("inventories"."initial" >= 0),
	CONSTRAINT "inventory_used_non_negative" CHECK ("inventories"."used" >= 0),
	CONSTRAINT "inventory_received_non_negative" CHECK ("inventories"."received" >= 0),
	CONSTRAINT "inventory_returned_non_negative" CHECK ("inventories"."returned" >= 0)
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" varchar(255),
	"username" varchar(64) NOT NULL,
	"password_hash" text,
	"avatar" text,
	"organization_id" uuid NOT NULL,
	"type" "member_type" DEFAULT 'member' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "members_username_unique" UNIQUE("username"),
	CONSTRAINT "members_username_lowercase" CHECK ("members"."username" = lower("members"."username")),
	CONSTRAINT "members_username_not_blank" CHECK ("members"."username" ~ '[^[:space:]]')
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(128) NOT NULL,
	"avatar" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products_meta_data" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"origin" "product_meta_data_origin" NOT NULL,
	"unit_price" numeric,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "metadata_project_product_unique" UNIQUE("project_id","product_id"),
	CONSTRAINT "products_meta_data_project_id_id_unique" UNIQUE("project_id","id"),
	CONSTRAINT "metadata_price_nonnegative" CHECK ("products_meta_data"."unit_price" >= 0 AND "products_meta_data"."unit_price" < 'Infinity'::numeric)
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(128) NOT NULL,
	"unit" "product_unit" NOT NULL,
	"size" numeric(6, 2) NOT NULL,
	"specific_gravity" numeric(6, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_org_id_unique" UNIQUE("organization_id","id"),
	CONSTRAINT "product_name_not_blank" CHECK (length(btrim("products"."name")) > 0),
	CONSTRAINT "product_size_positive" CHECK ("products"."size" > 0 AND "products"."size" < 'Infinity'::numeric),
	CONSTRAINT "product_sg_positive" CHECK ("products"."specific_gravity" > 0 AND "products"."specific_gravity" < 'Infinity'::numeric),
	CONSTRAINT "product_equipment_measures" CHECK ("products"."unit" <> 'equipment' OR ("products"."size" = trunc("products"."size") AND "products"."specific_gravity" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_organization_id_id_unique" UNIQUE("organization_id","id")
);
--> statement-breakpoint
CREATE TABLE "rigs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"name" varchar(128) NOT NULL,
	"type" "rig_type" NOT NULL,
	"water_depth" numeric(7, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rigs_project_id_id_unique" UNIQUE("project_id","id"),
	CONSTRAINT "rigs_water_depth_offshore_only" CHECK ("rigs"."type" = 'offshore' OR "rigs"."water_depth" IS NULL)
);
--> statement-breakpoint
CREATE TABLE "sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wells" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"rig_id" uuid,
	"name" varchar(128) NOT NULL,
	"designation" "well_designation",
	"type" "well_type" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wells_project_id_id_unique" UNIQUE("project_id","id")
);
--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_version_id_business_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."business_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_versions" ADD CONSTRAINT "business_versions_project_fk" FOREIGN KEY ("organization_id","project_id") REFERENCES "public"."projects"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edit_locks" ADD CONSTRAINT "edit_locks_project_fk" FOREIGN KEY ("organization_id","project_id") REFERENCES "public"."projects"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventories" ADD CONSTRAINT "inventory_project_well_fk" FOREIGN KEY ("project_id","well_id") REFERENCES "public"."wells"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventories" ADD CONSTRAINT "inventory_project_product_fk" FOREIGN KEY ("project_id","project_product_id") REFERENCES "public"."products_meta_data"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products_meta_data" ADD CONSTRAINT "metadata_project_fk" FOREIGN KEY ("organization_id","project_id") REFERENCES "public"."projects"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products_meta_data" ADD CONSTRAINT "metadata_product_fk" FOREIGN KEY ("organization_id","product_id") REFERENCES "public"."products"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rigs" ADD CONSTRAINT "rigs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wells" ADD CONSTRAINT "wells_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wells" ADD CONSTRAINT "wells_project_rig_fk" FOREIGN KEY ("project_id","rig_id") REFERENCES "public"."rigs"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_active_day_product_unique" ON "inventories" USING btree ("well_id","project_product_id","operational_date") WHERE "inventories"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "members_organization_primary_admin_unique" ON "members" USING btree ("organization_id") WHERE "members"."type" = 'primary_admin';--> statement-breakpoint
CREATE UNIQUE INDEX "product_unique" ON "products" USING btree ("organization_id",lower("name"),"unit","size",coalesce("specific_gravity", -1));
CREATE TABLE "wellbore_geometry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid,
	"well_id" uuid NOT NULL,
	"wellbore_id" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"name" text,
	"layer" text NOT NULL,
	"kind" text NOT NULL,
	"top_md_value" double precision NOT NULL,
	"top_md_unit" text NOT NULL,
	"top_md_ft" double precision NOT NULL,
	"bottom_md_value" double precision NOT NULL,
	"bottom_md_unit" text NOT NULL,
	"bottom_md_ft" double precision NOT NULL,
	"inside_diameter_value" double precision,
	"inside_diameter_unit" text,
	"inside_diameter_in" double precision,
	"diameter_value" double precision NOT NULL,
	"diameter_unit" text NOT NULL,
	"diameter_in" double precision NOT NULL,
	CONSTRAINT "geometry_identity" CHECK (version > 0 and (deleted_at is null) = (deleted_by is null) and (name is null or btrim(name) <> '') and layer in ('Actual','Planned') and kind in ('Hole section','Open hole','Casing','Liner','Tubing','Restriction')),
	CONSTRAINT "geometry_interval" CHECK (top_md_unit in ('ft','m') and bottom_md_unit in ('ft','m')
 and top_md_value >= 0 and top_md_value < 'Infinity' and bottom_md_value > 0 and bottom_md_value < 'Infinity'
 and top_md_ft >= 0 and bottom_md_ft > top_md_ft and bottom_md_ft < 'Infinity'),
	CONSTRAINT "geometry_tubular" CHECK (case when kind in ('Casing','Liner','Tubing') then
 num_nonnulls(inside_diameter_value,inside_diameter_unit,inside_diameter_in)=3 and inside_diameter_value>0 and inside_diameter_value<'Infinity'
 and inside_diameter_unit in ('in','mm') and inside_diameter_in>0 and inside_diameter_in<diameter_in
 else num_nonnulls(inside_diameter_value,inside_diameter_unit,inside_diameter_in)=0 end),
	CONSTRAINT "geometry_diameter" CHECK (diameter_unit in ('in','mm') and diameter_value > 0 and diameter_value < 'Infinity' and diameter_in > 0 and diameter_in < 'Infinity')
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "deleted_by" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "wells" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "wells" ADD COLUMN "deleted_by" uuid;--> statement-breakpoint
ALTER TABLE "wells" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "wellbore_geometry" ADD CONSTRAINT "geometry_bore_fk" FOREIGN KEY ("well_id","wellbore_id") REFERENCES "public"."wellbores"("well_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "geometry_owner" ON "wellbore_geometry" USING btree ("well_id","wellbore_id","layer");--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "project_state" CHECK (version>0 and (deleted_at is null)=(deleted_by is null));--> statement-breakpoint
ALTER TABLE "wells" ADD CONSTRAINT "well_state" CHECK (version>0 and (deleted_at is null)=(deleted_by is null));
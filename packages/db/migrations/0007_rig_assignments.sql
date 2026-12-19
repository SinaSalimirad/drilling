-- Run inside the Drizzle migration transaction. Keep legacy writers out during inspection.
LOCK TABLE wells, rigs IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
DO $guard$
DECLARE
  linked_wells text;
  unsafe_rigs text;
BEGIN
  SELECT string_agg(id::text, ', ') INTO linked_wells FROM wells WHERE rig_id IS NOT NULL;
  SELECT string_agg(id::text, ', ') INTO unsafe_rigs FROM rigs
    WHERE type = 'offshore' OR water_depth IS NOT NULL OR name !~ '[^[:space:]]';
  IF linked_wells IS NOT NULL OR unsafe_rigs IS NOT NULL THEN
    RAISE EXCEPTION 'Owner review required. Wells missing verified assignment dates: %. Rigs with missing or unverified depth, units or invalid name: %.',
      coalesce(linked_wells, 'none'), coalesce(unsafe_rigs, 'none');
  END IF;
END;
$guard$;
--> statement-breakpoint
CREATE TABLE "rig_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"project_id" uuid NOT NULL,
	"well_id" uuid NOT NULL,
	"rig_id" uuid NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"remarks" text,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "rig_assignments_period" CHECK (version > 0 and (effective_to is null or effective_to > effective_from))
);
--> statement-breakpoint
ALTER TABLE "rigs" ALTER COLUMN "water_depth" SET DATA TYPE numeric;--> statement-breakpoint
ALTER TABLE "rigs" ADD COLUMN "water_depth_unit" text;--> statement-breakpoint
ALTER TABLE "rigs" ADD COLUMN "water_depth_ft" double precision;--> statement-breakpoint
ALTER TABLE "rigs" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "rig_assignments" ADD CONSTRAINT "rig_assignments_well_fk" FOREIGN KEY ("project_id","well_id") REFERENCES "public"."wells"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rig_assignments" ADD CONSTRAINT "rig_assignments_rig_fk" FOREIGN KEY ("project_id","rig_id") REFERENCES "public"."rigs"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rig_assignments_well_start" ON "rig_assignments" USING btree ("well_id","effective_from");--> statement-breakpoint
CREATE INDEX "rig_assignments_rig_end" ON "rig_assignments" USING btree ("rig_id","effective_to");--> statement-breakpoint
ALTER TABLE "rigs" ADD CONSTRAINT "rigs_identity" CHECK (version > 0 and name ~ '[^[:space:]]');--> statement-breakpoint
ALTER TABLE "rigs" ADD CONSTRAINT "rigs_depth" CHECK (
      (type = 'onshore' and water_depth is null and water_depth_unit is null and water_depth_ft is null)
      or (type = 'offshore' and water_depth is not null and water_depth_unit is not null
        and water_depth_ft is not null and water_depth between 0 and 99999.99 and water_depth = trunc(water_depth, 2)
        and ((water_depth_unit = 'ft' and water_depth_ft = water_depth::double precision)
          or (water_depth_unit = 'm' and water_depth_ft = water_depth::double precision / 0.3048::double precision))));--> statement-breakpoint
ALTER TABLE "wells" ADD CONSTRAINT "wells_legacy_rig_unused" CHECK (rig_id is null);
--> statement-breakpoint
-- A closed singleton UUID range overlaps only the same ID. Both index keys
-- use PostgreSQL's native GiST range support without an extension.
CREATE TYPE rig_assignment_id_range AS RANGE (subtype = uuid);
--> statement-breakpoint
ALTER TABLE rig_assignments ADD CONSTRAINT rig_assignments_well_overlap
  EXCLUDE USING gist (rig_assignment_id_range(well_id, well_id, '[]') WITH &&,
                      daterange(effective_from, effective_to, '[)') WITH &&);
--> statement-breakpoint
ALTER TABLE rig_assignments ADD CONSTRAINT rig_assignments_rig_overlap
  EXCLUDE USING gist (rig_assignment_id_range(rig_id, rig_id, '[]') WITH &&,
                      daterange(effective_from, effective_to, '[)') WITH &&);

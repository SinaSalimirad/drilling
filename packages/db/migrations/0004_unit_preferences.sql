CREATE TABLE "unit_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"well_id" uuid,
	"module" text,
	"mode" text NOT NULL,
	"units" jsonb NOT NULL,
	"precision" jsonb NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "unit_preferences_scope" CHECK (("unit_preferences"."well_id" is null and "unit_preferences"."module" is null and "unit_preferences"."mode"='base') or
 ("unit_preferences"."well_id" is not null and ("unit_preferences"."module" is null or "unit_preferences"."module"='geometry') and "unit_preferences"."mode" in ('inherited','partial','detached'))),
	CONSTRAINT "unit_preferences_values" CHECK ("unit_preferences"."version">0 and jsonb_typeof("unit_preferences"."units")='object' and jsonb_typeof("unit_preferences"."precision")='object' and ("unit_preferences"."mode"<>'inherited' or ("unit_preferences"."units"='{}'::jsonb and "unit_preferences"."precision"='{}'::jsonb)))
);
--> statement-breakpoint
ALTER TABLE "wellbores" DROP CONSTRAINT "wellbores_branch";--> statement-breakpoint
ALTER TABLE "unit_preferences" ADD CONSTRAINT "unit_preferences_project_fk" FOREIGN KEY ("organization_id","project_id") REFERENCES "public"."projects"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_preferences" ADD CONSTRAINT "unit_preferences_well_fk" FOREIGN KEY ("project_id","well_id") REFERENCES "public"."wells"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unit_preferences_project" ON "unit_preferences" USING btree ("project_id") WHERE "unit_preferences"."well_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "unit_preferences_well" ON "unit_preferences" USING btree ("well_id") WHERE "unit_preferences"."module" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "unit_preferences_module" ON "unit_preferences" USING btree ("well_id","module") WHERE "unit_preferences"."module" is not null;--> statement-breakpoint
ALTER TABLE "wellbores" ADD CONSTRAINT "wellbores_branch" CHECK (
  ("wellbores"."parent_wellbore_id" is null and "wellbores"."kickoff_md_value" is null and "wellbores"."kickoff_md_unit" is null and "wellbores"."kickoff_md_ft" is null)
  or ("wellbores"."parent_wellbore_id" is not null and "wellbores"."parent_wellbore_id" <> "wellbores"."id"
  and "wellbores"."kickoff_md_value" is not null and "wellbores"."kickoff_md_unit" is not null and "wellbores"."kickoff_md_ft" is not null
  and (("wellbores"."kickoff_md_unit" = 'ft' and "wellbores"."kickoff_md_value" = "wellbores"."kickoff_md_ft")
    or ("wellbores"."kickoff_md_unit" = 'm' and "wellbores"."kickoff_md_value" / 0.3048::double precision = "wellbores"."kickoff_md_ft"))
  and "wellbores"."kickoff_md_ft" >= 0 and "wellbores"."kickoff_md_ft" < 'Infinity'::double precision));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.guard_wellbore_path() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Wellbore deletion is unavailable' USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF (NEW.id, NEW.well_id, NEW.parent_wellbore_id, NEW.kickoff_md_ft, NEW.kickoff_md_value, NEW.kickoff_md_unit, NEW.status)
       IS DISTINCT FROM
       (OLD.id, OLD.well_id, OLD.parent_wellbore_id, OLD.kickoff_md_ft, OLD.kickoff_md_value, OLD.kickoff_md_unit, OLD.status) THEN
      RAISE EXCEPTION 'Wellbore path and status are immutable' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.parent_wellbore_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.wellbores AS parent
      WHERE parent.well_id = NEW.well_id AND parent.id = NEW.parent_wellbore_id
        AND parent.deleted_at IS NULL
        AND (parent.kickoff_md_ft IS NULL OR parent.kickoff_md_ft <= NEW.kickoff_md_ft)
    ) THEN
      RAISE EXCEPTION 'Invalid wellbore parent or kickoff' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

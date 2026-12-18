CREATE TYPE "public"."wellbore_status" AS ENUM('planned', 'drilling', 'suspended', 'completed', 'abandoned');--> statement-breakpoint
CREATE TABLE "wellbores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"well_id" uuid NOT NULL,
	"parent_wellbore_id" uuid,
	"name" varchar(128) NOT NULL,
	"status" "wellbore_status" NOT NULL,
	"kickoff_md_value" double precision,
	"kickoff_md_unit" text,
	"kickoff_md_ft" double precision,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wellbores_well_id_id_unique" UNIQUE("well_id","id"),
	CONSTRAINT "wellbores_name_present" CHECK ("wellbores"."name" ~ '[^[:space:]]'),
	CONSTRAINT "wellbores_version_positive" CHECK ("wellbores"."version" > 0),
	CONSTRAINT "wellbores_deletion_pair" CHECK (("wellbores"."deleted_at" is null) = ("wellbores"."deleted_by" is null)),
	CONSTRAINT "wellbores_branch" CHECK (
  ("wellbores"."parent_wellbore_id" is null and "wellbores"."kickoff_md_value" is null and "wellbores"."kickoff_md_unit" is null and "wellbores"."kickoff_md_ft" is null)
  or ("wellbores"."parent_wellbore_id" is not null and "wellbores"."parent_wellbore_id" <> "wellbores"."id"
  and "wellbores"."kickoff_md_value" is not null and "wellbores"."kickoff_md_unit" is not null and "wellbores"."kickoff_md_ft" is not null
  and "wellbores"."kickoff_md_unit" = 'ft' and "wellbores"."kickoff_md_value" = "wellbores"."kickoff_md_ft"
  and "wellbores"."kickoff_md_ft" >= 0 and "wellbores"."kickoff_md_ft" < 'Infinity'::double precision))
);
--> statement-breakpoint
ALTER TABLE "wellbores" ADD CONSTRAINT "wellbores_well_id_wells_id_fk" FOREIGN KEY ("well_id") REFERENCES "public"."wells"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wellbores" ADD CONSTRAINT "wellbores_parent_same_well_fk" FOREIGN KEY ("well_id","parent_wellbore_id") REFERENCES "public"."wellbores"("well_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wellbores_one_root" ON "wellbores" USING btree ("well_id") WHERE "wellbores"."parent_wellbore_id" is null;--> statement-breakpoint
-- Phase 1 permits adding a leaf, never moving a branch. A self FK by itself
-- permits circular multi-row inserts. Require the parent to exist before each row.
CREATE FUNCTION public.guard_wellbore_path() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Wellbore deletion is unavailable' USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF (NEW.id, NEW.well_id, NEW.parent_wellbore_id, NEW.kickoff_md_ft, NEW.status)
       IS DISTINCT FROM
       (OLD.id, OLD.well_id, OLD.parent_wellbore_id, OLD.kickoff_md_ft, OLD.status) THEN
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
--> statement-breakpoint
CREATE TRIGGER wellbores_guard_path
BEFORE INSERT OR UPDATE OR DELETE ON public.wellbores
FOR EACH ROW EXECUTE FUNCTION public.guard_wellbore_path();

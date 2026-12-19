CREATE TABLE "mud_pumps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"well_id" uuid NOT NULL,
	"name" text NOT NULL,
	"manufacturer" text,
	"model" text,
	"stroke_length_value" double precision NOT NULL,
	"stroke_length_unit" text NOT NULL,
	"stroke_length_canonical" double precision NOT NULL,
	"maximum_spm" double precision,
	"rated_power_value" double precision,
	"rated_power_unit" text,
	"rated_power_canonical" double precision,
	"rated_pressure_value" double precision,
	"rated_pressure_unit" text,
	"rated_pressure_canonical" double precision,
	CONSTRAINT "pump_identity" CHECK ((deleted_at is null) = (deleted_by is null) and version > 0 and btrim(name) <> ''),
	CONSTRAINT "pump_stroke" CHECK (stroke_length_value > 0 and stroke_length_value < 'Infinity' and stroke_length_canonical > 0 and stroke_length_canonical < 'Infinity' and stroke_length_unit in ('in','mm')),
	CONSTRAINT "pump_maximum" CHECK (maximum_spm > 0 and maximum_spm < 'Infinity'),
	CONSTRAINT "pump_power" CHECK (num_nonnulls(rated_power_value,rated_power_unit,rated_power_canonical) in (0,3) and rated_power_value > 0 and rated_power_value < 'Infinity' and rated_power_canonical > 0 and rated_power_canonical < 'Infinity' and rated_power_unit in ('hp','kW')),
	CONSTRAINT "pump_pressure" CHECK (num_nonnulls(rated_pressure_value,rated_pressure_unit,rated_pressure_canonical) in (0,3) and rated_pressure_value > 0 and rated_pressure_value < 'Infinity' and rated_pressure_canonical > 0 and rated_pressure_canonical < 'Infinity' and rated_pressure_unit in ('psi','kPa','bar','MPa'))
);
--> statement-breakpoint
CREATE TABLE "pump_configurations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"pump_id" uuid NOT NULL,
	"effective_date" date NOT NULL,
	"liner_size_value" double precision NOT NULL,
	"liner_size_unit" text NOT NULL,
	"liner_size_canonical" double precision NOT NULL,
	"efficiency_value" double precision NOT NULL,
	"efficiency_unit" text NOT NULL,
	"efficiency_ratio" double precision NOT NULL,
	CONSTRAINT "pump_liner" CHECK ((deleted_at is null) = (deleted_by is null) and version > 0 and liner_size_value > 0 and liner_size_value < 'Infinity' and liner_size_canonical > 0 and liner_size_canonical < 'Infinity' and liner_size_unit in ('in','mm')),
	CONSTRAINT "pump_efficiency" CHECK (efficiency_ratio > 0 and efficiency_ratio <= 1 and efficiency_value > 0 and efficiency_value <= 100 and efficiency_unit = '%' and efficiency_ratio = efficiency_value / 100::double precision)
);
--> statement-breakpoint
CREATE TABLE "pump_daily_operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"pump_id" uuid NOT NULL,
	"operational_date" date NOT NULL,
	"is_active" boolean NOT NULL,
	"spm" double precision NOT NULL,
	CONSTRAINT "pump_speed" CHECK ((deleted_at is null) = (deleted_by is null) and version > 0 and ((is_active and spm > 0) or (not is_active and spm = 0)) and spm < 'Infinity')
);
--> statement-breakpoint
ALTER TABLE "unit_preferences" DROP CONSTRAINT "unit_preferences_scope";--> statement-breakpoint
ALTER TABLE "mud_pumps" ADD CONSTRAINT "mud_pumps_well_id_wells_id_fk" FOREIGN KEY ("well_id") REFERENCES "public"."wells"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pump_configurations" ADD CONSTRAINT "pump_configurations_pump_id_mud_pumps_id_fk" FOREIGN KEY ("pump_id") REFERENCES "public"."mud_pumps"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pump_daily_operations" ADD CONSTRAINT "pump_daily_operations_pump_id_mud_pumps_id_fk" FOREIGN KEY ("pump_id") REFERENCES "public"."mud_pumps"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mud_pumps_well" ON "mud_pumps" USING btree ("well_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pump_configuration_date" ON "pump_configurations" USING btree ("pump_id","effective_date") WHERE "pump_configurations"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "pump_configuration_parent" ON "pump_configurations" USING btree ("pump_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pump_operation_date" ON "pump_daily_operations" USING btree ("pump_id","operational_date") WHERE "pump_daily_operations"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "pump_operation_parent" ON "pump_daily_operations" USING btree ("pump_id","operational_date");--> statement-breakpoint
ALTER TABLE "unit_preferences" ADD CONSTRAINT "unit_preferences_scope" CHECK (("unit_preferences"."well_id" is null and "unit_preferences"."module" is null and "unit_preferences"."mode"='base') or
 ("unit_preferences"."well_id" is not null and ("unit_preferences"."module" is null or "unit_preferences"."module" in ('geometry','pumps')) and "unit_preferences"."mode" in ('inherited','partial','detached')));
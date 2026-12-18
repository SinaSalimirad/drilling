ALTER TABLE "sections" ADD COLUMN "well_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "sections" ADD COLUMN "name" varchar(128) NOT NULL;--> statement-breakpoint
ALTER TABLE "sections" ADD CONSTRAINT "sections_well_id_wells_id_fk" FOREIGN KEY ("well_id") REFERENCES "public"."wells"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sections" ADD CONSTRAINT "sections_well_id_id_unique" UNIQUE("well_id","id");--> statement-breakpoint
ALTER TABLE "inventories" ADD CONSTRAINT "inventory_well_section_fk" FOREIGN KEY ("well_id","section_id") REFERENCES "public"."sections"("well_id","id") ON DELETE no action ON UPDATE no action;

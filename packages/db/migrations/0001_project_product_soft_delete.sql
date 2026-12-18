ALTER TABLE "products_meta_data" DROP CONSTRAINT "metadata_project_product_unique";--> statement-breakpoint
ALTER TABLE "products_meta_data" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "products_meta_data" ADD COLUMN "deleted_by" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "metadata_active_project_product_unique" ON "products_meta_data" USING btree ("project_id","product_id") WHERE "products_meta_data"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE "products_meta_data" ADD CONSTRAINT "metadata_delete_pair" CHECK (("products_meta_data"."deleted_at" IS NULL) = ("products_meta_data"."deleted_by" IS NULL));
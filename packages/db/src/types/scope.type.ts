export type ProjectScope = { organization_id: string; project_id: string }
export type Page = { limit: number; offset: number }
export type Editor = ProjectScope & { actor_id: string; session_id: string }
export type Resource = {
  entity:
    | "inventory"
    | "project_product"
    | "project"
    | "well"
    | "wellbore"
    | "project_units"
    | "well_units"
    | "geometry_units"
  entity_id: string
}

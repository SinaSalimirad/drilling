export type ProjectScope = { organization_id: string; project_id: string }
export type Page = { limit: number; offset: number }
export type Editor = ProjectScope & { actor_id: string; session_id: string }
export type Resource = {
  entity:
    | "inventory"
    | "project_product"
    | "project"
    | "well"
    | "rig"
    | "rig_assignment"
    | "wellbore"
    | "wellbore_geometry"
    | "project_units"
    | "well_units"
    | "geometry_units"
    | "pumps_units"
    | "mud_pump"
    | "pump_configuration"
    | "pump_operation"
  entity_id: string
}

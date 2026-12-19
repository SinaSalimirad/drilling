import {
  type GeometryInput,
  type GeometryRecord,
  geometryRecord,
} from "@drilling/contracts/geometry"
import type { Transaction } from "@drilling/db"
import { type GeometryRow, saveGeometry } from "@drilling/db/geometry"
import type { Editor } from "@drilling/db/history"
import { toCanonical } from "@drilling/units"
import { measuredDepthFeet } from "@drilling/units/depth"
import { ApiError } from "../../errors/api-error"

export function present(row: GeometryRow) {
  const {
    id,
    well_id,
    wellbore_id,
    version,
    layer,
    kind,
    name,
    top_md_ft,
    bottom_md_ft,
    diameter_in,
    inside_diameter_in,
  } = row
  return geometryRecord.parse({
    id,
    well_id,
    wellbore_id,
    version,
    deleted: row.deleted_at !== null,
    layer,
    kind,
    name,
    top_md_ft,
    bottom_md_ft,
    diameter_in,
    inside_diameter_in,
    top_md: { value: row.top_md_value, unit: row.top_md_unit },
    bottom_md: { value: row.bottom_md_value, unit: row.bottom_md_unit },
    inside_diameter:
      row.inside_diameter_value === null
        ? null
        : { value: row.inside_diameter_value, unit: row.inside_diameter_unit },
    diameter: { value: row.diameter_value, unit: row.diameter_unit },
  })
}
export function canonical(input: GeometryInput) {
  const { top_md, bottom_md, diameter, inside_diameter } = input
  try {
    return {
      ...input,
      inside_diameter_in: inside_diameter
        ? toCanonical("diameter", inside_diameter.value, inside_diameter.unit)
        : null,
      top_md_ft: measuredDepthFeet(top_md.value, top_md.unit),
      bottom_md_ft: measuredDepthFeet(bottom_md.value, bottom_md.unit),
      diameter_in: toCanonical("diameter", diameter.value, diameter.unit),
    }
  } catch (error) {
    if (error instanceof RangeError) throw new ApiError("INVALID_INPUT")
    throw error
  }
}
export async function persist(tx: Transaction, editor: Editor, row: GeometryRecord) {
  const {
    id,
    well_id,
    wellbore_id,
    version,
    layer,
    kind,
    name,
    top_md_ft,
    bottom_md_ft,
    diameter_in,
    inside_diameter_in,
  } = row
  const ok = await saveGeometry(tx, {
    id,
    well_id,
    wellbore_id,
    version,
    layer,
    kind,
    name,
    top_md_ft,
    bottom_md_ft,
    diameter_in,
    inside_diameter_in,
    top_md_value: row.top_md.value,
    top_md_unit: row.top_md.unit,
    bottom_md_value: row.bottom_md.value,
    bottom_md_unit: row.bottom_md.unit,
    inside_diameter_value: row.inside_diameter?.value ?? null,
    inside_diameter_unit: row.inside_diameter?.unit ?? null,
    diameter_value: row.diameter.value,
    diameter_unit: row.diameter.unit,
    deleted_at: row.deleted ? new Date() : null,
    deleted_by: row.deleted ? editor.actor_id : null,
  })
  if (!ok) throw new ApiError("VERSION_CONFLICT")
}

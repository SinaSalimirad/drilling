import {
  type GeometryQuery,
  type GeometryRecord,
  geometryRecord,
  geometryResult,
} from "@drilling/contracts/geometry"
import { wellboreSchema } from "@drilling/contracts/wellbore"
import { db } from "@drilling/db"
import { geometryRows, recordedPath } from "@drilling/db/geometry"
import type { Editor } from "@drilling/db/history"
import { findWellbore } from "@drilling/db/wellbore"
import { ApiError } from "../../errors/api-error"
import { present } from "./geometry-records"
import { requireBore } from "./wellbore.service"

export function resolveGeometry(
  editor: Editor,
  wellId: string,
  boreId: string,
  query: GeometryQuery,
) {
  return db.transaction(
    async (tx) => {
      const bore = await requireBore(tx, editor, wellId, boreId)
      // Parent links are immutable under the wellbore path guard.
      const owners = [bore.id]
      let parent = query.mode === "owned" ? null : bore.parent_wellbore_id
      while (parent) {
        const ancestor = await findWellbore(tx, bore.well_id, parent)
        if (!ancestor || owners.includes(ancestor.id)) throw new ApiError("RESOURCE_NOT_FOUND")
        owners.push(ancestor.id)
        parent = ancestor.parent_wellbore_id
      }
      const at = query.recorded_as_of
      let records: GeometryRecord[]
      if (at) {
        const versions = await recordedPath(tx, editor, bore.well_id, owners, at)
        const sources = versions
          .filter((v) => v.entity === "wellbore")
          .map((v) => wellboreSchema.parse(v.snapshot))
        if (owners.some((id) => !sources.some((b) => b.id === id)))
          throw new ApiError("RESOURCE_NOT_FOUND")
        records = versions
          .filter((v) => v.entity === "wellbore_geometry")
          .map((v) => geometryRecord.parse(v.snapshot))
      } else records = (await geometryRows(tx, bore.well_id, owners)).map(present)
      const rows = records
        .filter((r) => !query.layer || query.layer === r.layer)
        .sort((a, b) => a.top_md_ft - b.top_md_ft || a.id.localeCompare(b.id))
      const own = rows.filter((r) => r.wellbore_id === bore.id)
      return geometryResult.parse({
        wellbore_id: bore.id,
        recorded_as_of: at ?? null,
        owned: own.filter((r) => !r.deleted),
        deleted: own.filter((r) => r.deleted),
        // A shared ancestor alone does not establish physical applicability.
        unresolved: rows.filter((r) => r.wellbore_id !== bore.id && !r.deleted),
        inherited: [],
      })
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  )
}

import { leaseResponseSchema } from "@drilling/contracts/editing"
import {
  preferencesSchema,
  type SettingsWrite,
  settingsHistory,
  settingsSchema,
  settingsSnapshot,
  type UnitParams,
  validPreferences,
} from "@drilling/contracts/units"
import { db, type Transaction } from "@drilling/db"
import {
  acquireLock,
  type Editor,
  history,
  type Resource,
  readVersion,
  recordVersion,
  releaseLock,
  renewLock,
} from "@drilling/db/history"
import { findProject, findWell } from "@drilling/db/projects"
import { lockPreferenceProject, preferenceRows, writePreferences } from "@drilling/db/units"
import {
  complete,
  defaults,
  type Effective,
  type Preferences,
  resolve,
  samePreferences,
  scopes,
} from "@drilling/units"
import { ApiError } from "../../errors/api-error"
import { finishEdit, verifyEdit } from "../../shared/editing"
import { pagination } from "../../shared/pagination"

const readOnly = { isolationLevel: "repeatable read", accessMode: "read only" } as const
function target({ scope, owner_id }: UnitParams): Resource {
  return { entity: `${scope}_units`, entity_id: owner_id }
}
async function authorize(tx: Transaction, editor: Editor, p: UnitParams) {
  if (p.scope === "project") {
    if (p.owner_id !== editor.project_id.toLowerCase() || !(await findProject(tx, editor)))
      throw new ApiError("RESOURCE_NOT_FOUND")
  } else if (!(await findWell(tx, editor, p.owner_id))) throw new ApiError("RESOURCE_NOT_FOUND")
}

async function current(tx: Transaction, editor: Editor, p: UnitParams) {
  await authorize(tx, editor, p)
  const rows = await preferenceRows(tx, editor, p.scope === "project" ? null : p.owner_id)
  const versions = { project: 0, well: 0, geometry: 0, pumps: 0 }
  let parent: Effective = {}
  for (const scope of scopes) {
    if (scope !== "project" && scope !== "well" && scope !== p.scope) continue
    const row = rows.find((r) => (r.module ?? (r.well_id ? "well" : "project")) === scope)
    versions[scope] = row?.version ?? 0
    let preferences = row
      ? preferencesSchema.parse({ mode: row.mode, units: row.units, precision: row.precision })
      : defaults(scope)
    const effective = resolve(scope, preferences, parent)
    if (preferences.mode === "base" || preferences.mode === "detached")
      preferences = complete(scope, effective)
    if (!validPreferences(scope, preferences)) throw new ApiError("INTERNAL_ERROR")
    if (scope === p.scope) {
      const relevant = Object.fromEntries(
        Object.entries(parent).filter(([key]) => Object.hasOwn(effective, key)),
      )
      return settingsSchema.parse({ ...p, preferences, effective, parent: relevant, versions })
    }
    parent = effective
  }
  throw new ApiError("INVALID_INPUT")
}

export function readSettings(editor: Editor, p: UnitParams) {
  return db.transaction((tx) => current(tx, editor, p), readOnly)
}
export function saveSettings(editor: Editor, p: UnitParams, input: SettingsWrite) {
  return db.transaction(
    async (tx) => {
      // Serialize the short read/resolve/write sequence, including first saves with no row yet.
      if (!(await lockPreferenceProject(tx, editor))) throw new ApiError("RESOURCE_NOT_FOUND")
      const state = await current(tx, editor, p)
      const version = state.versions[p.scope]
      const resource = target(p)
      const guard = { expected_version: input.expected_versions[p.scope], lock_id: input.lock_id }
      await verifyEdit(tx, editor, resource, guard, version)
      if (scopes.some((key) => state.versions[key] !== input.expected_versions[key]))
        throw new ApiError("VERSION_CONFLICT")
      let preferences: Preferences
      if ("version_id" in input) {
        const row = await readVersion(tx, editor, resource, input.version_id)
        if (!row) throw new ApiError("RESOURCE_NOT_FOUND")
        const source = settingsSnapshot.parse(row.snapshot)
        if (source.owner_id !== p.owner_id || source.scope !== p.scope)
          throw new ApiError("VERSION_CONFLICT")
        preferences = source.preferences
        if (preferences.mode === "detached" || preferences.mode === "base")
          preferences = complete(p.scope, resolve(p.scope, preferences))
      } else preferences = input.preferences
      if (!validPreferences(p.scope, preferences)) throw new ApiError("INVALID_INPUT")
      if (!samePreferences(state.preferences, preferences)) {
        if (
          !(await writePreferences(
            tx,
            editor,
            p.scope,
            p.scope === "project" ? null : p.owner_id,
            preferences,
            version,
          ))
        )
          throw new ApiError("VERSION_CONFLICT")
        const snapshot = settingsSnapshot.parse({
          ...p,
          version: version + 1,
          preferences,
          effective: resolve(p.scope, preferences, state.parent),
        })
        await recordVersion(
          tx,
          editor,
          resource,
          "version_id" in input ? "restore" : version === 0 ? "create" : "update",
          version + 1,
          snapshot,
        )
      }
      await finishEdit(tx, editor, resource, guard)
      return current(tx, editor, p)
    },
    { isolationLevel: "read committed" },
  )
}

export function versions(editor: Editor, p: UnitParams, query: Parameters<typeof pagination>[0]) {
  return db.transaction(async (tx) => {
    await authorize(tx, editor, p)
    const page = pagination(query)
    const { data, total } = await history(tx, editor, target(p), page)
    return settingsHistory.parse({
      ...page.info(total),
      data: data.map((row) => ({
        version_id: row.id,
        operation: row.operation,
        actor_id: row.actor_id,
        recorded_at: row.recorded_at_utc,
        snapshot: row.snapshot,
      })),
    })
  }, readOnly)
}
export function lease(editor: Editor, p: UnitParams, seconds: number, id?: string) {
  return db.transaction(async (tx) => {
    await authorize(tx, editor, p)
    const lock = id
      ? await renewLock(tx, editor, target(p), id, seconds)
      : await acquireLock(tx, editor, target(p), seconds)
    if (!lock) throw new ApiError(id ? "LOCK_EXPIRED" : "RESOURCE_LOCKED")
    return leaseResponseSchema.parse({
      lock_id: lock.lock_id,
      expires_at: lock.expires_at.toISOString(),
    })
  })
}
export function release(editor: Editor, p: UnitParams, id: string) {
  return db.transaction(async (tx) => {
    await authorize(tx, editor, p)
    if (!(await releaseLock(tx, editor, target(p), id))) throw new ApiError("LOCK_EXPIRED")
    return { released: true }
  })
}

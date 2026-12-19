import type { Project, Well } from "@drilling/contracts/projects"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { useBlocker } from "@tanstack/react-router"
import { Pencil, Trash2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { acquireSetup, projectError, releaseSetup } from "./api"
import { SetupForm } from "./create-form"
import { MigrationDialog, RigHistory } from "./rig-dialogs"

type Props = { project?: Project; row: Project | Well }
export function SetupActions({ project, row }: Props) {
  const [request, setRequest] = useState<{
    row: Project | Well
    remove: boolean
    migration?: boolean
  }>()
  const [history, setHistory] = useState(false)
  const label = project ? "well" : "project"
  return (
    <>
      <Button
        title={`Edit ${label}`}
        aria-label={`Edit ${row.name}`}
        onClick={() => setRequest({ row, remove: false })}
      >
        <Pencil size={14} />
      </Button>
      <Button
        title={`Remove ${label}`}
        aria-label={`Remove ${row.name}`}
        onClick={() => setRequest({ row, remove: true })}
      >
        <Trash2 size={14} />
      </Button>
      {"project_id" in row && (
        <>
          <Button onClick={() => setRequest({ row, remove: false, migration: true })}>
            Migration
          </Button>
          <Button onClick={() => setHistory(true)}>Rig history</Button>
          {history && <RigHistory well={row} close={() => setHistory(false)} />}
        </>
      )}
      {request && <EditSetup {...request} project={project} close={() => setRequest(undefined)} />}
    </>
  )
}
function EditSetup({
  project,
  row,
  remove,
  migration,
  close,
}: Props & { remove: boolean; migration?: boolean; close: () => void }) {
  const consumed = useRef(false)
  const [lock, setLock] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  useBlocker({ shouldBlockFn: () => pending, enableBeforeUnload: pending })
  useEffect(() => {
    let active = true
    let key = ""
    function drop(id: string) {
      void releaseSetup(row, id).catch(() => console.warn("Setup lease release unverified"))
    }
    const start = setTimeout(() => {
      void acquireSetup(row)
        .then((id) => {
          if (!active) return drop(id)
          key = id
          setLock(id)
        })
        .catch((e) => {
          if (active) setError(projectError(e))
        })
    }, 0)
    const timer = setInterval(() => {
      if (key)
        void acquireSetup(row, key)
          .then(() => {
            if (active) setError("")
          })
          .catch((e) => {
            if (active) setError(projectError(e))
          })
    }, 120000)
    return () => {
      active = false
      clearTimeout(start)
      clearInterval(timer)
      if (key && !consumed.current) drop(key)
    }
  }, [row])
  return (
    <Dialog
      title={
        migration
          ? "Migration"
          : `${remove ? "Remove" : "Edit"} ${project ? "well" : "project"} · v${row.version}`
      }
      onClose={() => {
        if (!pending) close()
      }}
    >
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={!!error} className="min-w-0">
        {!lock ? (
          !error && <p role="status">Acquiring edit lock…</p>
        ) : migration && "project_id" in row ? (
          <MigrationDialog
            well={row}
            lock={lock}
            pending={setPending}
            consumed={() => {
              consumed.current = true
            }}
            close={close}
          />
        ) : (
          <SetupForm
            project={project}
            edit={{
              row,
              lock,
              remove,
              consumed: () => {
                consumed.current = true
              },
              pending: setPending,
            }}
            onCreated={close}
          />
        )}
      </fieldset>
    </Dialog>
  )
}

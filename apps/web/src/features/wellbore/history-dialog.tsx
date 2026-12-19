import { useProject } from "../../lib/project-context"
import type { Wellbore } from "@drilling/contracts/wellbore"
import { Button } from "@drilling/ui/components/button"
import { Dialog } from "@drilling/ui/components/dialog"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { hierarchy, history, message, restore } from "./api"

function Branch({ row, byParent }: { row: Wellbore; byParent: Map<string | null, Wellbore[]> }) {
  return (
    <li className="break-words border-l py-1 pl-3">
      <strong>{row.name}</strong> · {row.status} · v{row.version}
      {row.kickoff_md && ` · KOP ${row.kickoff_md.value} ${row.kickoff_md.unit}`}
      <ul>
        {byParent.get(row.id)?.map((child) => (
          <Branch key={child.id} row={child} byParent={byParent} />
        ))}
      </ul>
    </li>
  )
}

function RecordedTree({ rows }: { rows: Wellbore[] }) {
  const children = new Map<string | null, Wellbore[]>()
  for (const row of rows) {
    const siblings = children.get(row.parent_wellbore_id)
    if (siblings) siblings.push(row)
    else children.set(row.parent_wellbore_id, [row])
  }

  return (
    <ul>
      {children.get(null)?.map((root) => (
        <Branch key={root.id} row={root} byParent={children} />
      ))}
    </ul>
  )
}

export function HistoryDialog({
  row,
  close,
  saved,
}: {
  row: Wellbore
  close: () => void
  saved: (row: Wellbore) => Promise<void>
}) {
  const { api } = useProject()
  const [page, setPage] = useState(1)
  const [asOf, setAsOf] = useState("")
  const recorded = useQuery({
    queryKey: ["recorded-wellbores", row.well_id, asOf],
    enabled: !!asOf,
    queryFn: ({ signal }) => hierarchy(api, row.well_id, signal, asOf),
    retry: false,
  })
  const versions = useQuery({
    queryKey: ["wellbore-history", row.id, page],
    queryFn: ({ signal }) => history(api, row, page, signal),
    retry: false,
  })
  const save = useMutation({
    mutationFn: (id: string) => restore(api, row, id),
    onSuccess: saved,
    retry: false,
  })
  return (
    <Dialog
      title="Wellbore history"
      onClose={() => {
        if (!save.isPending) close()
      }}
    >
      <p className="mb-3 break-words text-muted-foreground">
        {row.name} · v{row.version} · Only the name can be restored.
      </p>
      {asOf && (
        <section className="mb-3 rounded border bg-muted p-3 text-xs">
          <div className="flex items-center justify-between">
            <strong>Recorded hierarchy</strong>
            <Button onClick={() => setAsOf("")}>Hide</Button>
          </div>
          <p className="mb-2">{asOf}</p>
          {recorded.isPending ? (
            <p role="status">Loading…</p>
          ) : recorded.isError ? (
            <p role="alert">{message(recorded.error)}</p>
          ) : (
            <RecordedTree rows={recorded.data} />
          )}
        </section>
      )}
      {versions.isPending ? (
        <p role="status">Loading versions…</p>
      ) : versions.isError ? (
        <p role="alert">
          {message(versions.error)}
          <Button onClick={() => versions.refetch()}>Retry</Button>
        </p>
      ) : (
        <>
          {versions.data.data.map(({ version_id, snapshot, operation, recorded_at }) => (
            <div key={version_id} className="flex items-center gap-2 border-t py-3">
              <div className="min-w-0 flex-1">
                <strong className="break-words">
                  v{snapshot.version} · {snapshot.name}
                </strong>
                <p className="text-xs text-muted-foreground">
                  {operation} · {new Date(recorded_at).toLocaleString()}
                </p>
              </div>
              <Button aria-pressed={asOf === recorded_at} onClick={() => setAsOf(recorded_at)}>
                View tree
              </Button>
              <Button
                className="control"
                disabled={save.isPending || save.isError || row.name === snapshot.name}
                onClick={() => {
                  if (
                    window.confirm(
                      `Restore the name “${snapshot.name}” from version ${snapshot.version}?`,
                    )
                  )
                    save.mutate(version_id)
                }}
              >
                Restore
              </Button>
            </div>
          ))}
          {versions.data.total_pages > 1 && (
            <div className="flex items-center justify-between">
              <Button
                disabled={page === 1 || save.isPending}
                onClick={() => {
                  setAsOf("")
                  setPage(page - 1)
                }}
              >
                Previous
              </Button>
              {page} / {versions.data.total_pages}
              <Button
                disabled={page >= versions.data.total_pages || save.isPending}
                onClick={() => {
                  setAsOf("")
                  setPage(page + 1)
                }}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
      {save.isPending && <p role="status">Restoring…</p>}
      {save.isError && (
        <p role="alert" className="text-destructive">
          {message(save.error)}
        </p>
      )}
    </Dialog>
  )
}

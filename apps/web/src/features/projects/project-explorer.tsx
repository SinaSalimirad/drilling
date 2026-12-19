import { Button } from "@drilling/ui/components/button"
import { DropdownMenu, MenuItem } from "@drilling/ui/components/dropdown-menu"
import { useForm, useStore } from "@tanstack/react-form"
import { ChevronRight, Ellipsis, FolderPlus, PanelLeftClose, Search } from "lucide-react"
import { type KeyboardEvent, type ReactNode, useEffect, useState } from "react"
import type { Node } from "./explorer-data"

export type Action = { label: string; run: () => void }
export function Actions({ node, items }: { node: Node; items: Action[] }) {
  if (!items.length) return null
  return (
    <DropdownMenu
      label={`Actions for ${node.label}`}
      trigger={<Ellipsis size={15} />}
      className="shrink-0 rounded p-1 text-muted-foreground hover:bg-accent focus-visible:opacity-100"
    >
      {items.map((item) => (
        <MenuItem key={item.label} onClick={item.run}>
          {item.label}
        </MenuItem>
      ))}
    </DropdownMenu>
  )
}
export function BranchStatus({ node }: { node: Node }) {
  if (node.notice)
    return (
      <div
        role={node.notice.retry ? "alert" : "status"}
        className="py-1 text-xs text-muted-foreground"
      >
        {node.notice.text}{" "}
        {node.notice.retry && (
          <Button className="text-primary" onClick={() => node.notice?.retry?.()}>
            Retry
          </Button>
        )}
      </div>
    )
  if (node.children?.length === 0)
    return <p className="py-1 text-xs text-muted-foreground">No {node.label.toLowerCase()} yet.</p>
  return null
}

function scrollSelected(element: HTMLButtonElement | null) {
  element?.scrollIntoView({ block: "nearest" })
}

function matches(node: Node, filter: string): boolean {
  return (
    [
      node.label,
      node.key,
      node.rig?.id,
      node.rig?.type,
      node.well?.designation,
      node.well?.type,
    ].some((value) => value?.toLowerCase().includes(filter)) ||
    !!node.children?.some((child) => matches(child, filter))
  )
}

function arrows(
  event: KeyboardEvent<HTMLButtonElement>,
  node: Node,
  parent: string | undefined,
  expanded: boolean,
  toggle: () => void,
) {
  const button = event.currentTarget
  const rows = Array.from(
    button.closest("nav")?.querySelectorAll<HTMLButtonElement>("button[data-node]") ?? [],
  )
  const index = rows.indexOf(button)
  switch (event.key) {
    case "ArrowDown":
      rows[index + 1]?.focus()
      break
    case "ArrowUp":
      rows[index - 1]?.focus()
      break
    case "Home":
      rows[0]?.focus()
      break
    case "End":
      rows.at(-1)?.focus()
      break
    case "ArrowRight":
      if (node.children && !expanded) toggle()
      else if (expanded && node.children?.length) rows[index + 1]?.focus()
      break
    case "ArrowLeft":
      if (expanded) toggle()
      else rows.find((row) => row.dataset.node === parent)?.focus()
      break
    default:
      return
  }
  event.preventDefault()
}

export function ProjectExplorer({
  roots,
  selected,
  open,
  toggle,
  choose,
  actions,
  create,
  collapse,
  footer,
  reset,
}: {
  roots: Node[]
  selected: string
  open: Set<string>
  toggle: (key: string) => void
  choose: (node: Node) => void
  actions: (node: Node) => Action[]
  create: () => void
  collapse: () => void
  footer: ReactNode
  reset: number
}) {
  const [width, setWidth] = useState(260)

  const search = useForm({ defaultValues: { filter: "" } })
  const filter = useStore(search.store, (state) => state.values.filter.trim().toLowerCase())
  useEffect(() => {
    if (reset) search.reset()
  }, [reset, search])
  function resize(value: number) {
    setWidth(Math.min(430, Math.max(216, value)))
  }
  function render(node: Node, depth: number, parent?: string): ReactNode {
    if (filter && !matches(node, filter)) return null
    const expanded =
      !!node.children &&
      (open.has(node.key) || (!!filter && node.children.some((child) => matches(child, filter))))
    const Icon = node.icon
    const flip = () => toggle(node.key)
    return (
      <li key={node.key}>
        <div
          className="explorer-row tree-row"
          style={{ paddingLeft: 4 + depth * 14 }}
          data-current={node.key === selected}
        >
          {node.children ? (
            <Button
              className="size-5 p-0"
              aria-label={`${expanded ? "Collapse" : "Expand"} ${node.label}`}
              aria-expanded={expanded}
              onClick={flip}
            >
              <ChevronRight className={expanded ? "rotate-90" : ""} />
            </Button>
          ) : (
            <span className="w-5 shrink-0" />
          )}
          <button
            type="button"
            className="flex h-full min-w-0 flex-1 items-center gap-2 text-left"
            onContextMenu={(event) => {
              const menu = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
                'button[aria-haspopup="menu"]',
              )
              if (menu) {
                event.preventDefault()
                menu.click()
              }
            }}
            ref={node.key === selected ? scrollSelected : undefined}
            data-node={node.key}
            aria-current={node.key === selected}
            title={node.label}
            onClick={() => choose(node)}
            onKeyDown={(e) => arrows(e, node, parent, expanded, flip)}
          >
            <Icon size={15} className="shrink-0" />
            <span className="truncate">{node.label}</span>
          </button>
          <Actions node={node} items={actions(node)} />
        </div>
        {(expanded || (!node.children && node.notice)) && (
          <div style={{ paddingLeft: 28 + depth * 14 }}>
            <BranchStatus node={node} />
          </div>
        )}
        {expanded && <ul>{node.children?.map((child) => render(child, depth + 1, node.key))}</ul>}
      </li>
    )
  }
  return (
    <aside className="side-panel relative flex min-h-0 flex-col border-r" style={{ width }}>
      <div className="panel-heading explorer-heading">
        <h2 className="mr-auto">Project Explorer</h2>
        <Button title="New project" aria-label="New project" onClick={create}>
          <FolderPlus size={16} />
        </Button>
        <Button title="Collapse explorer" aria-label="Collapse explorer" onClick={collapse}>
          <PanelLeftClose size={16} />
        </Button>
      </div>
      <div className="p-2">
        <search.Field name="filter">
          {(field) => (
            <label className="control w-full">
              <Search size={14} className="text-muted-foreground" />
              <input
                type="search"
                aria-label="Filter loaded items"
                placeholder="Filter loaded items"
                className="min-w-0 flex-1 outline-none"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </label>
          )}
        </search.Field>
      </div>
      <nav className="min-h-0 flex-1 overflow-auto px-1 pb-3" aria-label="Project Explorer">
        <ul>{roots.map((node) => render(node, 0))}</ul>
        {filter && !roots.some((node) => matches(node, filter)) && (
          <p className="p-2 text-muted-foreground">No loaded items match.</p>
        )}
        {footer}
      </nav>
      <button
        type="button"
        aria-label="Resize explorer"
        title="Drag or use left and right arrow keys"
        className="absolute inset-y-0 right-0 hidden w-1 cursor-col-resize touch-none hover:bg-primary/40 lg:block"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            resize(e.clientX - (e.currentTarget.parentElement?.getBoundingClientRect().left ?? 0))
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault()
            resize(width + (e.key === "ArrowRight" ? 12 : -12))
          }
        }}
      />
    </aside>
  )
}

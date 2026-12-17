import { Button } from "@drilling/ui/components/button"
import { DropdownMenu, MenuItem } from "@drilling/ui/components/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@drilling/ui/components/tabs"
import { ChevronDown, ChevronUp, Ellipsis, Rows2 } from "lucide-react"
import { useLayoutEffect, useRef, useState } from "react"
import { type Command, type Group, type Module, modules } from "./commands"

export type Layout = "Expanded" | "Compact" | "Collapsed"

function RibbonCommand({ command }: { command: Command }) {
  const { label, icon: Icon, active, disabled, run, shortcut } = command
  const hint = disabled ?? shortcut
  return (
    <Button
      className="ribbon-action"
      title={hint ? `${label} · ${hint}` : label}
      aria-label={label}
      aria-pressed={active}
      disabled={!!disabled}
      onClick={run}
    >
      <Icon />
      <span>{label}</span>
    </Button>
  )
}

function Toolbar({ groups, compact }: { groups: Group[]; compact: boolean }) {
  const bar = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const node = bar.current
    if (!node) return
    setWidth(node.clientWidth - 8)
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const itemWidth = compact ? 38 : 86
  let used = 0
  const split = groups.findIndex((group, index) => {
    used += group.commands.length * itemWidth + 25
    return used + (index === groups.length - 1 ? 0 : 60) > width
  })
  const overflow = split < 0 ? [] : groups.slice(split)
  return (
    <div
      ref={bar}
      className={compact ? "ribbon compact" : "ribbon"}
      style={{ "--command-width": `${itemWidth}px` } as React.CSSProperties}
    >
      {groups.slice(0, split < 0 ? groups.length : split).map((group) => (
        <fieldset key={group.label} aria-label={group.label} className="command-group">
          <div className="flex">
            {group.commands.map((command) => (
              <RibbonCommand key={command.label} command={command} />
            ))}
          </div>
          {!compact && <span className="text-muted-foreground text-[11px]">{group.label}</span>}
        </fieldset>
      ))}
      {!!overflow.length && (
        <DropdownMenu
          label="More commands"
          trigger={
            <>
              <Ellipsis />
              More
            </>
          }
          className="flex w-14 flex-col items-center rounded-md py-1 hover:bg-muted"
        >
          {overflow.map((group) => (
            <div key={group.label}>
              <div className="px-3 py-1 text-muted-foreground text-xs">{group.label}</div>
              {group.commands.map(({ label, icon: Icon, run, disabled }) => (
                <MenuItem key={label} disabled={!!disabled} onClick={run}>
                  <Icon size={16} />
                  {label}
                </MenuItem>
              ))}
            </div>
          ))}
        </DropdownMenu>
      )}
    </div>
  )
}

function revealActiveTab(tab: HTMLElement | null) {
  tab?.scrollIntoView({ block: "nearest", inline: "nearest" })
}

export function Ribbon({
  active,
  select,
  groups,
  layout,
  setLayout,
}: {
  active: Module
  select: (tab: Module) => void
  groups: Group[]
  layout: Layout
  setLayout: (layout: Layout) => void
}) {
  const collapsed = layout === "Collapsed"
  return (
    <Tabs
      value={active}
      className="shrink-0 gap-0"
      onValueChange={(value) => {
        const tab = modules.find((tab) => tab === value)
        if (tab) select(tab)
      }}
    >
      <div className="flex h-10 shrink-0 items-center justify-between border-b bg-card px-3">
        <nav aria-label="Modules" className="flex h-full overflow-x-auto scrollbar-none">
          <TabsList
            aria-label="Modules"
            variant="line"
            className="shrink-0 gap-0 p-0 group-data-horizontal/tabs:h-full"
            transition={{ type: "tween", duration: 0.2, ease: "easeOut" }}
          >
            {modules.map((tab) => (
              <TabsTrigger
                key={tab}
                ref={tab === active ? revealActiveTab : undefined}
                value={tab}
                className="module h-full flex-none rounded-none border-0 text-[13px] text-foreground"
                onClick={() => {
                  if (collapsed) setLayout("Expanded")
                }}
              >
                {tab}
              </TabsTrigger>
            ))}
          </TabsList>
        </nav>
        <div className="flex shrink-0 items-center pl-2">
          <DropdownMenu
            label="Ribbon layout"
            className="flex items-center gap-1 rounded-md p-1.5 hover:bg-muted"
            trigger={
              <>
                <Rows2 size={16} />
                <ChevronDown size={14} />
              </>
            }
          >
            {(["Expanded", "Compact", "Collapsed"] as const).map((mode) => (
              <MenuItem key={mode} onClick={() => setLayout(mode)}>
                <Rows2 size={16} />
                {mode}
                {mode === layout && " ✓"}
              </MenuItem>
            ))}
          </DropdownMenu>
          <Button
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand ribbon" : "Collapse ribbon"}
            title="Toggle ribbon · Ctrl+F1"
            onClick={() => setLayout(collapsed ? "Expanded" : "Collapsed")}
          >
            {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          </Button>
        </div>
      </div>
      {!collapsed && (
        <TabsContent value={active} render={<div />} className="text-[13px]">
          <Toolbar groups={groups} compact={layout === "Compact"} />
        </TabsContent>
      )}
    </Tabs>
  )
}

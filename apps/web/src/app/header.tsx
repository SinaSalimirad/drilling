import { Button } from "@drilling/ui/components/button"
import { Bell, CircleHelp, Search, Settings, UserRound } from "lucide-react"
import { useState } from "react"
import type { Command, DialogName } from "./commands"

export function Header({ open }: { open: (dialog: DialogName) => void }) {
  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b bg-card px-4 sm:grid sm:grid-cols-[1fr_minmax(240px,34%)_1fr]">
      <div className="flex items-center gap-2">
        <svg
          viewBox="0 0 32 36"
          width="27"
          height="32"
          fill="currentColor"
          className="text-primary"
          aria-hidden="true"
        >
          <path d="M16 1 4 16Q0 22 3 28L23 10Z" />
          <path d="M25 13 5 31Q9 35 15 35L30 21Q29 18 25 13Z" />
          <path d="M30 25 20 35Q29 33 30 25Z" />
        </svg>
        <strong className="text-lg tracking-tight">DMR</strong>
        <span className="ml-1 hidden border-l pl-3 font-medium text-muted-foreground lg:block">
          Daily Mud Report
        </span>
      </div>
      <Button
        aria-label="Search commands"
        onClick={() => open("Search commands")}
        className="h-8 min-w-0 justify-start border bg-background px-3 text-muted-foreground"
      >
        <Search size={16} />
        <span className="hidden sm:inline">Search commands...</span>
        <kbd className="ml-auto hidden rounded border bg-card px-1.5 text-[11px] sm:block">
          Ctrl K
        </kbd>
      </Button>
      <div className="flex items-center justify-end gap-1">
        {(
          [
            ["Notifications", Bell],
            ["Help", CircleHelp],
            ["Settings", Settings],
            ["Profile", UserRound],
          ] as const
        ).map(([name, Icon]) => (
          <Button
            key={name}
            title={name}
            aria-label={name}
            className={name === "Profile" ? "ml-2 rounded-full bg-accent text-primary" : ""}
            onClick={() => open(name)}
          >
            <Icon size={18} />
          </Button>
        ))}
      </div>
    </header>
  )
}

export function Palette({
  commands,
  close,
  search,
}: {
  search: React.RefObject<HTMLInputElement | null>
  commands: Command[]
  close: () => void
}) {
  const [query, setQuery] = useState("")
  const matches = commands.filter((c) => c.label.toLowerCase().includes(query.trim().toLowerCase()))
  function execute(command: Command) {
    close()
    command.run()
  }
  return (
    <>
      <input
        ref={search}
        type="search"
        aria-label="Find a command"
        placeholder="Search modules and commands"
        className="mb-2 w-full rounded-md border p-2"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && matches.length && !matches[0].disabled) execute(matches[0])
          if (event.key === "ArrowDown")
            event.currentTarget.nextElementSibling
              ?.querySelector<HTMLButtonElement>("button:enabled")
              ?.focus()
        }}
      />
      <div className="max-h-[45dvh] overflow-auto">
        {matches.map((command) => (
          <Button
            className="w-full justify-start p-2"
            key={command.label}
            onKeyDown={(event) => {
              if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
              event.preventDefault()
              const buttons =
                event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                  "button:enabled",
                )
              if (!buttons) return
              const next =
                Array.from(buttons).indexOf(event.currentTarget) +
                (event.key === "ArrowDown" ? 1 : -1)
              const target = buttons[next] ?? search.current
              target?.focus()
            }}
            disabled={!!command.disabled}
            title={command.disabled}
            onClick={() => execute(command)}
          >
            <command.icon size={16} />
            {command.label}
            <kbd className="ml-auto text-xs">{command.shortcut}</kbd>
          </Button>
        ))}
        {!matches.length && <p>No matching commands</p>}
      </div>
    </>
  )
}

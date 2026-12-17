import { Menu } from "@base-ui/react/menu"

export function DropdownMenu({
  label,
  trigger,
  children,
  className,
}: {
  label: string
  trigger: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={label} title={label} className={className}>
        {trigger}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-30">
          <Menu.Popup className="max-h-(--available-height) min-w-44 overflow-y-auto rounded-lg border bg-popover p-1 text-[13px] shadow-md outline-none">
            {children}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}

export function MenuItem({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Menu.Item
      disabled={disabled}
      onClick={onClick}
      className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 outline-none data-highlighted:bg-accent data-disabled:cursor-default data-disabled:opacity-45"
    >
      {children}
    </Menu.Item>
  )
}

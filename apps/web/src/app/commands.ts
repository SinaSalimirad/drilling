import {
  Activity,
  Archive,
  Beaker,
  Boxes,
  Calculator,
  CalendarDays,
  ChartNoAxesCombined,
  CircleHelp,
  ClipboardList,
  Cog,
  Database,
  Droplets,
  FilePlus2,
  FileText,
  FlaskConical,
  FolderOpen,
  FolderPlus,
  Gauge,
  GitBranch,
  History,
  Layers,
  ListFilter,
  type LucideIcon,
  Package,
  PanelLeft,
  PanelRight,
  Printer,
  Ruler,
  Settings,
  ShieldCheck,
  Table2,
  TowerControl,
  UserRound,
  Users,
  Workflow,
  Wrench,
} from "lucide-react"

export const modules = [
  "Home",
  "Data",
  "Mud",
  "Geometry",
  "Equipment",
  "Calculations",
  "Reports",
  "Administration",
] as const
export type Module = (typeof modules)[number]
export const views = [
  "Daily report",
  "Mud properties",
  "Trends",
  "Well schematic",
  "Inventory",
  "Product",
  "Project",
  "Well",
] as const
export type View = (typeof views)[number]
export function isDataView(view: View) {
  return view === "Product" || view === "Inventory" || view === "Project" || view === "Well"
}

export type DialogName =
  | "Search commands"
  | "Settings"
  | "Help"
  | "Profile"
  | "Notifications"
  | "Open project"
  | "Well details"

export type Command = {
  label: string
  icon: LucideIcon
  run: () => void
  shortcut?: string
  active?: boolean
  disabled?: string
}
export type Group = { label: string; commands: Command[] }

export function commandGroups(state: {
  view: View
  hasPreview: boolean
  explorer: boolean
  inspector: boolean
  toggleExplorer: () => void
  toggleInspector: () => void
  show: (view: View) => void
  dialog: (name: DialogName) => void
  today: () => void
  canPrint: boolean
}): Record<Module, Group[]> {
  const group = (label: string, ...commands: Command[]) => ({ label, commands })
  const unavailable = (label: string, icon: LucideIcon): Command => ({
    label,
    icon,
    disabled: "Unavailable in read-only preview",
    run: () => {},
  })
  const dialog = (label: DialogName, icon: LucideIcon): Command => ({
    label,
    icon,
    run: () => state.dialog(label),
  })
  const view = (label: View, icon: LucideIcon): Command => ({
    label,
    icon,
    active: state.view === label,
    run: () => state.show(label),
  })
  const report = view("Daily report", FileText)
  const properties = view("Mud properties", FlaskConical)
  const trends = view("Trends", ChartNoAxesCombined)
  const schematic = view("Well schematic", Layers)
  const details = dialog("Well details", ClipboardList)
  const open = dialog("Open project", FolderOpen)
  const print: Command = {
    label: "Print",
    icon: Printer,
    run: () => requestAnimationFrame(() => window.print()),
    disabled: !state.canPrint
      ? "Print permission required"
      : !state.hasPreview
        ? "No data for this context"
        : undefined,
  }
  const panelDisabled = isDataView(state.view) ? "Unavailable in this view" : undefined
  const panels = group(
    "Workspace",
    {
      label: "Explorer",
      icon: PanelLeft,
      active: !panelDisabled && state.explorer,
      disabled: panelDisabled,
      run: state.toggleExplorer,
      shortcut: "Alt+E",
    },
    {
      label: "Inspector",
      icon: PanelRight,
      active: !panelDisabled && state.inspector,
      disabled: panelDisabled,
      run: state.toggleInspector,
      shortcut: "Alt+I",
    },
    dialog("Settings", Settings),
  )
  const daily = group("Report", report, unavailable("New report", FilePlus2), print)
  const mud = group("Mud analysis", properties, trends)
  const inventory = view("Inventory", Boxes)
  const well = group("Well", details, schematic)
  return {
    Home: [
      daily,
      group("Navigation", open, details, { label: "Today", icon: CalendarDays, run: state.today }),
      group("Engineering", properties, trends, schematic),
      panels,
    ],
    Data: [
      group("Setup", view("Project", FolderPlus), view("Well", TowerControl)),
      group("Project data", open, details, inventory),
      group("Records", report, properties, unavailable("History", History)),
      panels,
    ],
    Mud: [
      mud,
      group("Materials", view("Product", Package), inventory),
      group(
        "Fluid system",
        unavailable("Systems", Droplets),
        unavailable("Rheology", Beaker),
        unavailable("Checks", Table2),
      ),
      daily,
      panels,
    ],
    Geometry: [
      well,
      group(
        "Geometry",
        unavailable("Wellbores", GitBranch),
        unavailable("Surveys", Ruler),
        unavailable("Sections", ListFilter),
      ),
      panels,
    ],
    Equipment: [
      well,
      group(
        "Equipment",
        unavailable("Pumps", Gauge),
        unavailable("Drill string", Wrench),
        unavailable("Solids control", Cog),
      ),
      panels,
    ],
    Calculations: [
      mud,
      group(
        "Calculations",
        unavailable("Hydraulics", Workflow),
        unavailable("Volumes", Calculator),
        unavailable("Pressure", Activity),
      ),
      panels,
    ],
    Reports: [
      daily,
      group(
        "Analysis",
        trends,
        properties,
        unavailable("Recaps", Archive),
        unavailable("Versions", History),
      ),
      panels,
    ],
    Administration: [
      group("Project", open, details),
      group(
        "Administration",
        unavailable("Users", Users),
        unavailable("Permissions", ShieldCheck),
        unavailable("Audit log", Database),
      ),
      group("Support", dialog("Help", CircleHelp), dialog("Profile", UserRound)),
      panels,
    ],
  }
}

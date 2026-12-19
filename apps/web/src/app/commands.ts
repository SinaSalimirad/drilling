import {
  Activity,
  Archive,
  Beaker,
  Box,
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
  type LucideIcon,
  Maximize,
  Network,
  Package,
  PanelLeft,
  PanelRight,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Ruler,
  Settings,
  ShieldCheck,
  Table2,
  TowerControl,
  Trash2,
  UserRound,
  Users,
  Workflow,
  Wrench,
} from "lucide-react"
import type { WellboreWorkspace } from "../features/wellbore"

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
  "Mud Pumps",
  "Inventory",
  "Product",
  "Project",
  "Well",
  "Unit Settings",
] as const
export type View = (typeof views)[number]
export function isDataView(view: View) {
  return (
    view === "Product" ||
    view === "Mud Pumps" ||
    view === "Inventory" ||
    view === "Project" ||
    view === "Well" ||
    view === "Unit Settings"
  )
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
  pumpCommands?: Group[]
  geometry?: WellboreWorkspace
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
  const operational = isDataView(state.view)
  const details = operational
    ? { label: "Well details", icon: ClipboardList, run: () => state.show("Well") }
    : dialog("Well details", ClipboardList)
  const open = operational
    ? { label: "Open project", icon: FolderOpen, run: () => state.show("Project") }
    : dialog("Open project", FolderOpen)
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
      group(
        "Setup",
        view("Project", FolderPlus),
        view("Well", TowerControl),
        view("Unit Settings", Ruler),
      ),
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
    Geometry: state.geometry
      ? geometryGroups(state.geometry)
      : [group("Geometry", unavailable("Surveys", Ruler))],
    Equipment: [
      ...(state.pumpCommands ? [] : [well]),
      group(
        "Equipment",
        view("Mud Pumps", Gauge),
        unavailable("Drill string", Wrench),
        unavailable("Solids control", Cog),
      ),
      ...(state.pumpCommands ?? [panels]),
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

function geometryGroups(w: WellboreWorkspace): Group[] {
  const missing = !w.ready || !w.bore ? "Select or create a wellbore" : undefined
  const readOnly = !w.editable ? "Select an owned section" : undefined
  return [
    {
      label: "Wellbores",
      commands: [
        {
          label: "Explorer",
          icon: PanelLeft,
          active: w.explorer,
          disabled: missing,
          run: () => w.toggleExplorer(!w.explorer),
        },
        {
          label: "New wellbore",
          icon: FilePlus2,
          disabled: w.asOf
            ? "Historical geometry"
            : w.bore
              ? "Root already exists"
              : !w.well || !w.ready
                ? "Select a well"
                : undefined,
          run: () => w.edit("New wellbore"),
        },
        {
          label: "New sidetrack",
          icon: GitBranch,
          disabled: w.asOf ? "Historical geometry" : missing,
          run: () => w.edit("New sidetrack"),
        },
      ],
    },
    {
      label: "Geometry",
      commands: [
        {
          label: "Add section",
          icon: Plus,
          disabled: w.canWrite ? missing : "Current geometry required",
          run: () => w.edit("Add section"),
        },
        {
          label: "Edit section",
          icon: Pencil,
          disabled: readOnly,
          run: () => w.edit("Edit section"),
        },
        { label: "Remove", icon: Trash2, disabled: readOnly, run: () => w.edit("Remove section") },
        {
          label: "Rename",
          icon: Pencil,
          disabled: !w.asOf && w.saved && w.ready ? undefined : "Select a saved wellbore",
          run: () => w.edit("Rename wellbore"),
        },
        {
          label: "History",
          icon: History,
          disabled: !w.asOf && w.saved && w.ready ? undefined : "Select a saved wellbore",
          run: () => w.edit("Wellbore history"),
        },
      ],
    },
    {
      label: "Schematic",
      commands: [
        {
          label: "Selected bore",
          icon: Layers,
          active: !w.full,
          disabled: missing,
          run: () => {
            w.setFull(false)
            w.fit()
          },
        },
        {
          label: "Full well",
          icon: Network,
          active: w.full,
          disabled: missing,
          run: () => {
            w.setFull(true)
            w.fit()
          },
        },
        { label: "Fit view", icon: Maximize, disabled: missing, run: w.fit },
        {
          label: "Depth labels",
          icon: Ruler,
          active: w.depth,
          disabled: missing,
          run: () => w.setDepth(!w.depth),
        },
        { label: "3D", icon: Box, disabled: "3D viewer unavailable", run: () => {} },
      ],
    },
    ...(w.well === "sample"
      ? [
          {
            label: "Preview",
            commands: [
              { label: "Reset sample", icon: RotateCcw, run: () => w.edit("Reset sample") },
            ],
          },
        ]
      : []),
  ]
}

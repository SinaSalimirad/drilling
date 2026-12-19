import type { GeometryRecord } from "@drilling/contracts/geometry"
export type Bore = {
  id: string
  name: string
  parent: string | null
  kickoff: number | null
  // Explicit display references supplied only by the example, never inferred from MD.
  shared: string[]
}
export const kinds = ["Casing", "Liner", "Open hole", "Tubing"] as const
export type Section = {
  id: string
  owner: string
  kind: GeometryRecord["kind"]
  source?: GeometryRecord
  layer: "Actual" | "Planned"
  diameter: number
  top: number
  bottom: number
}
export type Draft = {
  bores: Bore[]
  sections: Section[]
  boreId: string
  sectionId: string
}
export const empty: Draft = { bores: [], sections: [], boreId: "", sectionId: "" }
export const sample: Draft = {
  boreId: "st1",
  sectionId: "liner",
  bores: [
    { id: "main", name: "Main Bore", parent: null, kickoff: null, shared: [] },
    {
      id: "st1",
      name: "ST-01",
      parent: "main",
      kickoff: 1800,
      shared: ["outer", "p1", "inner", "p2"],
    },
    {
      id: "st2",
      name: "ST-02",
      parent: "st1",
      kickoff: 3000,
      shared: ["outer", "p1", "inner", "p2", "liner", "p4"],
    },
  ],
  sections: [
    {
      id: "outer",
      owner: "main",
      kind: "Casing",
      layer: "Actual",
      diameter: 20,
      top: 0,
      bottom: 1000,
    },
    {
      id: "inner",
      owner: "main",
      kind: "Casing",
      layer: "Actual",
      diameter: 13.375,
      top: 0,
      bottom: 1800,
    },
    {
      id: "main-hole",
      owner: "main",
      kind: "Open hole",
      layer: "Actual",
      diameter: 12.25,
      top: 1800,
      bottom: 3800,
    },
    {
      id: "liner",
      owner: "st1",
      kind: "Liner",
      layer: "Actual",
      diameter: 9.625,
      top: 1800,
      bottom: 3000,
    },
    {
      id: "hole",
      owner: "st1",
      kind: "Open hole",
      layer: "Actual",
      diameter: 8.5,
      top: 3000,
      bottom: 4000,
    },
    {
      id: "branch",
      owner: "st2",
      kind: "Open hole",
      layer: "Actual",
      diameter: 8.5,
      top: 3000,
      bottom: 4200,
    },
    {
      id: "p1",
      owner: "main",
      kind: "Casing",
      layer: "Planned",
      diameter: 20,
      top: 0,
      bottom: 1000,
    },
    {
      id: "p2",
      owner: "main",
      kind: "Casing",
      layer: "Planned",
      diameter: 13.375,
      top: 0,
      bottom: 1800,
    },
    {
      id: "p3",
      owner: "main",
      kind: "Open hole",
      layer: "Planned",
      diameter: 12.25,
      top: 1800,
      bottom: 4000,
    },
    {
      id: "p4",
      owner: "st1",
      kind: "Liner",
      layer: "Planned",
      diameter: 9.625,
      top: 1800,
      bottom: 3200,
    },
    {
      id: "p5",
      owner: "st1",
      kind: "Open hole",
      layer: "Planned",
      diameter: 8.5,
      top: 3000,
      bottom: 4500,
    },
    {
      id: "p6",
      owner: "st2",
      kind: "Open hole",
      layer: "Planned",
      diameter: 8.5,
      top: 3000,
      bottom: 4400,
    },
  ],
}
const exampleLinks = new Map([
  ["outer", "p1"],
  ["inner", "p2"],
  ["main-hole", "p3"],
  ["liner", "p4"],
  ["hole", "p5"],
  ["branch", "p6"],
])
export function comparison(sections: Section[]) {
  const plans = sections.filter((s) => s.layer === "Planned")
  const rows = sections
    .filter((s) => s.layer === "Actual")
    .map((actual) => {
      const planned = plans.find(
        (p) => p.kind === actual.kind && p.id === exampleLinks.get(actual.id),
      )
      return { actual, planned }
    })
  return [
    ...rows,
    ...plans
      .filter((p) => !rows.some((r) => r.planned === p))
      .map((planned) => ({ actual: undefined, planned })),
  ]
}
export function lineage(bores: Bore[], bore?: Bore) {
  const path: Bore[] = []
  while (bore) {
    path.unshift(bore)
    const parent = bore.parent
    bore = bores.find((b) => b.id === parent)
  }
  return path
}

export function section(source: GeometryRecord): Section {
  return {
    source,
    id: source.id,
    owner: source.wellbore_id,
    layer: source.layer,
    kind: source.kind,
    diameter: source.diameter_in,
    top: source.top_md_ft,
    bottom: source.bottom_md_ft,
  }
}

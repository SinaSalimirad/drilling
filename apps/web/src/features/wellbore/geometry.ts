import type { GeometryRecord } from "@drilling/contracts/geometry"
export type Bore = {
  id: string
  name: string
  parent: string | null
  kickoff: number | null
}
export type Section = {
  id: string
  owner: string
  kind: GeometryRecord["kind"]
  source: GeometryRecord
  layer: "Actual" | "Planned"
  diameter: number
  top: number
  bottom: number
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

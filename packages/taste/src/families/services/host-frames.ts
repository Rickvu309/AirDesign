import { type Child, columnFrame, type LayoutFrame, originBox, rowFrame } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"

export function narrowed(kit: Kit, depth: number): Kit {
  const taken = 2 * depth * kit.number("{part.boundary.zone.inset}")
  return {
    ...kit,
    number: (reference) =>
      reference === "{layout.region.body.w}" ? kit.number(reference) - taken : kit.number(reference),
  }
}

export function beside(kit: Kit, children: readonly Child[]): Child {
  return rowFrame(
    "Hosts",
    { sizing: { w: "hug", h: "hug" }, gap: kit.number("{gap.group}"), align: "top-left" },
    children,
  )
}

export function hostFrame(kit: Kit, name: string, children: readonly Child[], icon = ""): Child {
  return kit.part("boundary", { name, outline: "zone", icon }, { sizing: { w: "hug", h: "hug" }, children })
}

export function stacked(kit: Kit, children: readonly Child[]): Child {
  return columnFrame(
    "Cluster parts",
    { sizing: { w: "hug", h: "hug" }, gap: kit.number("{gap.group}"), align: "top-left" },
    children,
  )
}

export function bodyFrame(name: string, children: readonly Child[]): LayoutFrame {
  return columnFrame(
    name,
    {
      box: originBox("{layout.region.body.w}", "{layout.region.body.h}"),
      sizing: { w: "fixed", h: "fixed" },
      gap: "{gap.group}",
      align: "center-center",
    },
    children,
  )
}

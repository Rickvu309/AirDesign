import * as doom from "@airdesign/doom"
import type { Placed } from "@/editing/slide-geometry"
import { holdsPicture } from "../canvas-gestures/index"

const solid = 0.9

const holdsScreenshot = (view: doom.Doom, frame: doom.NodeId) =>
  doom
    .childrenOf(view, frame)
    .some(
      (node) =>
        doom.propOf(node, "hidden") === true && doom.propOf(node, "locked") === true && holdsPicture(view, node.id),
    )

const covers = (node: doom.Node | undefined) =>
  (doom.propOf(node, "geometry")?.kind ?? "rect") === "rect" &&
  (doom.propOf(node, "opacity") ?? 1) >= solid &&
  (doom.propOf(node, "fills") ?? []).some(({ visible = true, opacity = 1 }) => visible && opacity >= solid)

export function screenUnder(view: doom.Doom, chains: readonly (readonly Placed[])[]): doom.NodeId | null {
  for (const chain of chains) {
    const screen = chain.findLast(({ id }) => holdsScreenshot(view, id))
    if (screen !== undefined) return screen.id
    const last = chain.at(-1)
    if (last === undefined) continue
    if (holdsPicture(view, last.id)) return last.id
    if (covers(view.nodes.get(last.id))) return null
  }
  return null
}

export function carriesPicture({ items, types }: DataTransfer): boolean {
  const files = [...items].filter(({ kind }) => kind === "file")
  return files.length === 0 ? types.includes("Files") : files.length === 1 && files[0]!.type.startsWith("image/")
}

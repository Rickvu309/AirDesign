import * as doom from "@airdesign/doom"

import type { BlockDetached, Problem } from "./problem-words.js"

const fieldWords: Readonly<Record<string, string>> = {
  geometry: "path",
  parent: "place",
  fills: "fill",
  strokes: "stroke",
}

const unlinksBy: doom.ByKind<boolean, "field" | "parent"> = {
  link: true,
  binding: true,
  type: false,
  mark: false,
  value: false,
  definition: false,
  film: false,
  theme: false,
  whole: false,
}

function unlinks(write: doom.Write): boolean {
  const cell = doom.cellOf(write.prop)
  if (cell.kind === "field") return !doom.keptByHand(cell.prop, false)
  return cell.kind === "parent" ? write.value !== null : unlinksBy[cell.kind]
}

export function detachedBlocks(before: doom.Doom, writes: readonly doom.Write[]): readonly BlockDetached[] {
  return writes.flatMap((write) => {
    if (write.prop !== "origin" || write.value !== null) return []
    if (doom.propOf(before.nodes.get(write.node), "origin") === undefined) return []
    const inside = new Set(doom.descendantsOf(before, write.node).map(({ id }) => id))
    const cause = writes.find((each) => inside.has(each.node) && unlinks(each))
    if (cause === undefined) return []
    return [
      {
        code: "block-detached" as const,
        node: write.node,
        layer: cause.node,
        field: fieldWords[cause.prop] ?? cause.prop,
      },
    ]
  })
}

export const writtenNow = (writes: readonly doom.Write[]) => {
  const written = new Set<string>(writes.map(({ node }) => node))
  return (problem: Problem) =>
    problem.code !== "stale-number" || written.has(problem.node) || written.has(problem.block)
}

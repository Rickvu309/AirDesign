import { identityMatrix, multiplyMatrix, type Resolved } from "@airdesign/doom"
import { type Matrix, sightMatrix } from "./geometry.js"
import type { FlatShot, Sight } from "./shot.js"
import type { Way } from "./smear.js"

export type Room = { readonly width: number; readonly height: number }

export function viewsOf({ layers, depth }: FlatShot, sightOf: (id: string | null, beat: number) => Sight) {
  const depthOf = ({ id }: Resolved) => depth?.[id] ?? 0

  const wayFor =
    ({ width, height }: Room, id: string | null, outer: Matrix = identityMatrix): Way =>
    (beat) =>
      multiplyMatrix(outer, sightMatrix(sightOf(id, beat), width, height))

  function waysIn(size: Room, outer: Matrix) {
    const ways = new Map<number, Way>([[0, wayFor(size, null, outer)]])
    for (const node of layers) if (!ways.has(depthOf(node))) ways.set(depthOf(node), wayFor(size, node.id, outer))
    return (deep: number) => ways.get(deep)!
  }

  return { depthOf, wayFor, waysIn }
}

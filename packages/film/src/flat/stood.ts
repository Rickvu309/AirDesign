import { applyMatrix, identityMatrix, invertMatrix, multiplyMatrix, type Resolved } from "@airdesign/doom"
import { type Matrix, sightMatrix, zoomOf } from "./geometry.js"
import { type Mover, sightInto } from "./motion.js"
import { type Posed, posed } from "./posed.js"
import type { FlatShot } from "./shot.js"

export type Spot = { readonly x: number; readonly y: number }

export type Found = Posed & {
  readonly source: Resolved
  readonly parent: Matrix
  readonly top: string
  readonly opacity: number
}

export function found(layers: readonly Resolved[], id: string, mover: Mover, beat: number): Found | null {
  const visit = (nodes: readonly Resolved[], parent: Matrix, seen: number, top: string | null): Found | null => {
    for (const source of nodes) {
      const one = posed(source, mover.now(source.id, beat), parent)
      const opacity = seen * source.opacity * one.now.opacity
      const above = top ?? source.id
      if (source.id === id) return { ...one, source, parent, top: above, opacity }
      const inner = visit(source.children, one.inside, opacity, above)
      if (inner !== null) return inner
    }
    return null
  }
  return visit(layers, identityMatrix, 1, null)
}

const viewOf = (shot: FlatShot, id: string | null, beat: number, { w, h }: FlatShot["size"]) =>
  sightMatrix(sightInto(shot, id, beat), w, h)

export const across = (before: FlatShot, from: string | null, after: FlatShot, to: string | null): Matrix =>
  multiplyMatrix(invertMatrix(viewOf(after, to, 0, after.size)), viewOf(before, from, before.beats, after.size))

export type Stand = {
  readonly x: number
  readonly y: number
  readonly wide: number
  readonly tall: number
  readonly zoom: number
  readonly turn: number
  readonly radius: number
}

export function standOf({ node: { box, radius }, matrix }: Pick<Posed, "node" | "matrix">, view: Matrix): Stand {
  const seen = multiplyMatrix(view, matrix)
  const [a, b, c, d] = seen
  const zoom = zoomOf(seen)
  return {
    ...applyMatrix(seen, { x: box.w / 2, y: box.h / 2 }),
    wide: box.w * Math.hypot(a, b),
    tall: box.h * Math.hypot(c, d),
    zoom,
    turn: (Math.atan2(b, a) * 180) / Math.PI,
    radius: radius[0] * zoom,
  }
}

export const turnBetween = (from: number, to: number) => ((((from - to + 180) % 360) + 360) % 360) - 180

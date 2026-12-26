import { applyMatrix, identityMatrix, invertMatrix, multiplyMatrix, type Resolved } from "@airdesign/doom"
import { type Matrix, sightMatrix, zoomOf } from "./geometry.js"
import { type Mover, type Now, sightInto } from "./motion.js"
import { type Posed, posed } from "./posed.js"
import type { FlatShot } from "./shot.js"

export type Spot = { readonly x: number; readonly y: number }

export type Found = Posed & { readonly source: Resolved; readonly top: string; readonly opacity: number }

export function pathTo(nodes: readonly Resolved[], id: string): readonly Resolved[] | null {
  for (const node of nodes) {
    if (node.id === id) return [node]
    const inner = pathTo(node.children, id)
    if (inner !== null) return [node, ...inner]
  }
  return null
}

export function foundAt(path: readonly Resolved[], mover: Mover, beat: number): Found {
  let opacity = 1
  let inside: Matrix = identityMatrix
  let one: Posed | null = null
  for (const source of path) {
    const now = mover.now(source.id, beat)
    one = posed(source, now, inside)
    inside = one.inside
    opacity *= source.opacity * now.opacity
  }
  return { ...one!, source: path.at(-1)!, top: path[0]!.id, opacity }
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
  readonly uneven: number
  readonly turn: number
  readonly radius: number
}

const degreesOf = ([a, b]: Matrix) => (Math.atan2(b, a) * 180) / Math.PI

export function standOf(
  { node: { box, radius }, now, matrix }: Pick<Posed, "node" | "now" | "matrix">,
  view: Matrix,
): Stand {
  const seen = multiplyMatrix(view, matrix)
  const [a, b, c, d] = seen
  const zoom = zoomOf(seen)
  return {
    ...applyMatrix(seen, { x: box.w / 2, y: box.h / 2 }),
    wide: box.w * Math.hypot(a, b),
    tall: box.h * Math.hypot(c, d),
    zoom,
    uneven: unevenOf(now),
    turn: degreesOf(seen),
    radius: radius[0] * zoom,
  }
}

const unevenOf = ({ scaleX, scaleY }: Now) => (scaleX > 0 && scaleY > 0 ? Math.sqrt(scaleX / scaleY) : 1)

export function ownStand(source: Resolved, now: Now, parent: Matrix): Stand {
  const stand = standOf(posed(source, now, parent), identityMatrix)
  return { ...stand, turn: degreesOf(parent) + source.box.rotation + now.rotate }
}

export const nearTurn = (turn: number, to: number) => to + ((((turn - to + 180) % 360) + 360) % 360) - 180

export function between(from: Stand, to: Stand, share: number): Stand {
  const mix = (one: number, other: number) => one + (other - one) * share
  return {
    x: mix(from.x, to.x),
    y: mix(from.y, to.y),
    wide: Math.max(0, mix(from.wide, to.wide)),
    tall: Math.max(0, mix(from.tall, to.tall)),
    zoom: mix(from.zoom, to.zoom),
    uneven: mix(from.uneven, to.uneven),
    turn: mix(from.turn, to.turn),
    radius: Math.max(0, mix(from.radius, to.radius)),
  }
}

export const spun = ({ x, y }: Spot, degrees: number, scale: number): Spot => {
  const angle = (degrees * Math.PI) / 180
  const [cos, sin] = [Math.cos(angle) * scale, Math.sin(angle) * scale]
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

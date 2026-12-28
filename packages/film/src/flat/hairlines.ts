import { multiplyMatrix, type Resolved } from "@airdesign/doom"
import type { Brush } from "./brush.js"
import { clamp, smooth } from "../pose/numbers.js"
import { cornersIn, type Matrix } from "./geometry.js"
import type { Moment } from "./mean.js"
import type { Mover } from "./motion.js"
import type { Way } from "./smear.js"
import { foundAt } from "./stood.js"

const steadyWidth = 2
const exactWidth = 4
const speeds = { least: 0.001, full: 0.015 }
const instant = 1e-3
const landing = 4
const heldBeats = 64

export type Stir = { readonly across: number; readonly down: number }
export type Hairline = { readonly width: number; readonly strength: number }

const resting: Stir = { across: 0, down: 0 }
const shareOf = (speed: number) => smooth(clamp((speed - speeds.least) / (speeds.full - speeds.least)))

export function hairline(width: number, zoom: number, share: () => number): Hairline {
  const seen = width * zoom
  const steady = seen <= 0 || seen >= steadyWidth ? 0 : share()
  if (steady === 0) return { width, strength: 1 }
  const drawn = seen + (steadyWidth - seen) * steady
  return { width: drawn / zoom, strength: seen / drawn }
}

export function paintSteadily(
  brush: Brush,
  { geometry, box: { w, h }, radius, fills }: Resolved,
  [a, b, c, d]: Matrix,
  stir: () => Stir,
): boolean {
  if (geometry !== null && geometry.kind !== "rect") return false
  const [wider, taller] = [Math.hypot(a, b), Math.hypot(c, d)]
  if (Math.min(w * wider, h * taller) >= exactWidth || (stir().across === 0 && stir().down === 0)) return false
  const [wide, tall] = [hairline(w, wider, () => stir().across), hairline(h, taller, () => stir().down)]
  if (wide.strength === 1 && tall.strength === 1 && radius.some((corner) => corner > 0)) return false
  const colors = fills.flatMap((fill) => (fill.kind === "solid" ? [fill] : []))
  if (colors.length < fills.length) return false
  for (const { color, opacity } of colors) {
    brush.save()
    brush.globalAlpha *= opacity * wide.strength * tall.strength
    brush.fillStyle = color
    brush.fillRect((w - wide.width) / 2, (h - tall.width) / 2, wide.width, tall.width)
    brush.restore()
  }
  return true
}

type Corners = { readonly matrix: Matrix; readonly corners: ReturnType<typeof cornersIn> }

const along = (x: number, y: number) => {
  const long = Math.hypot(x, y)
  return long === 0 ? [0, 0] : [x / long, y / long]
}

function movedBetween({ corners: from, matrix: [a, b, c, d] }: Corners, { corners: to }: Corners): Stir {
  const [level, upright] = [along(a, b), along(c, d)]
  const most = ([x, y]: readonly number[]) =>
    Math.max(...from.map((corner, at) => Math.abs((to[at]!.x - corner.x) * y! - (to[at]!.y - corner.y) * x!)))
  return { across: shareOf(most(upright)), down: shareOf(most(level)) }
}

export function stirrer(layers: readonly Resolved[], mover: Mover) {
  const paths = new Map<string, readonly Resolved[]>()
  const visit = (node: Resolved, holders: readonly Resolved[]) => {
    const path = [...holders, node]
    paths.set(node.id, path)
    for (const child of node.children) visit(child, path)
  }
  for (const node of layers) visit(node, [])
  const known = new Map<string, Stir>()
  const places = new Map<number, Map<string, Corners>>()
  let { open, close } = { open: 0, close: 0 }
  let wide = 0
  let wayOf: (top: Resolved) => Way

  function placeAt(id: string, path: readonly Resolved[], beat: number): Corners {
    const when = Math.round(beat * 1e6)
    const held = places.get(when) ?? new Map<string, Corners>()
    places.set(when, held)
    const found = held.get(id)
    if (found !== undefined) return found
    const { matrix: stands, node } = foundAt(path, mover, beat)
    const matrix = multiplyMatrix(wayOf(path[0]!)(beat), stands)
    const made = { matrix, corners: cornersIn(matrix, { x: 0, y: 0, w: node.box.w, h: node.box.h }) }
    held.set(id, made)
    return made
  }

  function measured(id: string): Stir {
    const path = paths.get(id)
    if (path === undefined || close - open < instant) return resting
    const frame = 2 * (close - open)
    let { across, down } = { across: 1, down: 1 }
    for (let ahead = 0; ahead < landing && across + down > 0; ahead++) {
      const [from, to] = [open, close].map((beat) => placeAt(id, path, beat + ahead * frame))
      const then = movedBetween(from!, to!)
      across = Math.min(across, then.across + ahead / landing)
      down = Math.min(down, then.down + ahead / landing)
    }
    return { across, down }
  }

  return {
    begin(during: Moment, width: number, ways: typeof wayOf) {
      known.clear()
      if (width !== wide || places.size > heldBeats) places.clear()
      wide = width
      open = during.open
      close = during.close
      wayOf = ways
    },
    of(id: string): Stir {
      const stir = known.get(id) ?? measured(id)
      known.set(id, stir)
      return stir
    },
  }
}

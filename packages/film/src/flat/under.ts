import type { Matrix } from "./geometry.js"

export type Cut = {
  readonly matrix: Matrix
  readonly w: number
  readonly h: number
  readonly radius: number
  readonly oval: boolean
}

export type Placed = {
  readonly shot: string
  readonly id: string
  readonly parent: string | null
  readonly w: number
  readonly h: number
  readonly matrix: Matrix
  readonly within: Matrix
  readonly opacity: number
  readonly cuts: readonly Cut[]
  readonly behind: readonly Cut[]
  readonly mask: boolean
  readonly travels: boolean
}

const unseen = 0.02
const smallest = 0.012

type Spot = { readonly x: number; readonly y: number }

function insideOf({ matrix: [a, b, c, d, e, f] }: Pick<Cut, "matrix">, { x, y }: Spot) {
  const area = a * d - b * c
  if (Math.abs(area) < 1e-18) return null
  const [across, down] = [x - e, y - f]
  return { x: (d * across - c * down) / area, y: (a * down - b * across) / area, zoom: Math.sqrt(Math.abs(area)) }
}

function near(layer: Pick<Placed, "matrix" | "w" | "h">, spot: Spot): boolean {
  const at = insideOf(layer, spot)
  if (at === null) return false
  const holds = (place: number, side: number) => {
    const spare = Math.max(0, (smallest / at.zoom - side) / 2)
    return place >= -spare && place <= side + spare
  }
  return holds(at.x, layer.w) && holds(at.y, layer.h)
}

function shows(cut: Cut, spot: Spot): boolean {
  const at = insideOf(cut, spot)
  if (at === null) return false
  const { w, h, oval } = cut
  if (at.x < 0 || at.y < 0 || at.x > w || at.y > h) return false
  if (oval) return Math.hypot((2 * at.x) / w - 1, (2 * at.y) / h - 1) <= 1
  const radius = Math.min(cut.radius, w / 2, h / 2)
  const past = (place: number, side: number) => Math.max(radius - place, place - side + radius, 0)
  return Math.hypot(past(at.x, w), past(at.y, h)) <= radius + 1e-9
}

const nameOf = ({ shot, id }: Placed) => `${shot} ${id}`

export function layersIn(copies: readonly Placed[]) {
  const clearest = new Map<string, Placed>()
  for (const each of copies) {
    const other = clearest.get(nameOf(each))
    if (other === undefined || each.opacity >= other.opacity) clearest.set(nameOf(each), each)
  }
  const isShown = ({ opacity, cuts, behind, ...own }: Placed, spot: Spot) => {
    const inAll = (all: readonly Cut[]) => all.every((cut) => shows(cut, spot))
    return opacity > unseen && near(own, spot) && inAll(cuts) && (behind.length === 0 || !inAll(behind))
  }
  return {
    layers: copies.filter((each) => clearest.get(nameOf(each)) === each),
    under(x: number, y: number): readonly Placed[] {
      const found = copies.filter((each) => isShown(each, { x, y })).toReversed()
      return [...new Set(found.map((each) => clearest.get(nameOf(each))!))]
    },
  }
}

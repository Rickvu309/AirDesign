import { type Box3, type Matrix4, Vector3 } from "three"
import type { Moment, Size } from "../light/show.js"
import type { Eye } from "../pose/eye.js"
import { radians } from "../pose/numbers.js"

const leastPixels = [185, 110, 55, 30, 17, 10]
const perSlot = 1e6
const fullCrowd = 300
const large = 110
const unseen = 5
const margin = 1.15

function levelAt(pixels: number): number {
  const found = leastPixels.findIndex((least) => pixels > least)
  return found < 0 ? leastPixels.length : found
}

export function details() {
  const chosen = new Map<number, number>()
  const spot = new Vector3()
  const from = new Vector3()
  const ahead = new Vector3()
  let sharp = 0
  let widest = 0
  let again = false
  return {
    begin({ when }: Moment, { at, look, degrees }: Eye, { width, height }: Size) {
      again = when === "close"
      if (!again) chosen.clear()
      from.copy(at)
      ahead.subVectors(look, at).normalize()
      const rise = Math.tan((degrees * radians) / 2)
      sharp = height / 2 / rise
      widest = Math.atan(rise * Math.hypot(1, width / height) * margin)
    },
    of(slot: number, index: number, among: number, place: Matrix4, { min, max }: Box3): number {
      const key = slot * perSlot + index
      const known = again ? chosen.get(key) : undefined
      if (known !== undefined) return known
      const half = (Math.max(max.x - min.x, max.y - min.y) / 2) * place.getMaxScaleOnAxis()
      const far = spot.setFromMatrixPosition(place).sub(from).length()
      const reach = half * Math.SQRT2 * margin
      const outside = far > reach && spot.angleTo(ahead) > widest + Math.asin(reach / far)
      const pixels = (half * sharp) / Math.max(half, far)
      const share = Math.min(1, Math.max(Math.sqrt(fullCrowd / among), pixels / large))
      const level = Math.max(outside ? unseen : 0, levelAt(pixels * share))
      chosen.set(key, level)
      return level
    },
  }
}

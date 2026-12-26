import { type Vector, dot, unit } from "./camera.ts"
import type { Space } from "./space.ts"

const least = 6
const mostOfPicture = 0.02
const turns = 48

function largestPatch(hot: Uint8Array, wide: number): { readonly patch: readonly number[]; readonly all: number } {
  const seen = new Uint8Array(hot.length)
  let patch: readonly number[] = []
  let all = 0
  for (let start = 0; start < hot.length; start += 1) {
    if (hot[start] === 0 || seen[start] === 1) continue
    const found = [start]
    seen[start] = 1
    for (let at = 0; at < found.length; at += 1) {
      const own = found[at]!
      const beside = [own - wide, own + wide]
      if (own % wide > 0) beside.push(own - 1)
      if (own % wide < wide - 1) beside.push(own + 1)
      for (const next of beside) {
        if (hot[next] !== 1 || seen[next] === 1) continue
        seen[next] = 1
        found.push(next)
      }
    }
    all += found.length
    if (found.length > patch.length) patch = found
  }
  return { patch, all }
}

export function sunSeen({ wide, high, focal, right, up, ahead }: Space, rgb: Float32Array, sky: Uint8Array) {
  const count = wide * high
  const hot = Uint8Array.from({ length: count }, (_, at) =>
    Math.min(rgb[at * 3]!, rgb[at * 3 + 1]!) > 250 && rgb[at * 3 + 2]! > 205 ? 1 : 0,
  )
  const { patch, all } = largestPatch(hot, wide)
  const heaven = sky.reduce((sum, one) => sum + one, 0)
  if (heaven < count * 0.05 || patch.length < least || patch.length > count * mostOfPicture) return undefined
  if (patch.length < all * 0.4) return undefined
  const x = patch.reduce((sum, at) => sum + (at % wide), 0) / patch.length
  const y = patch.reduce((sum, at) => sum + Math.floor(at / wide), 0) / patch.length
  const radius = Math.sqrt(patch.length / Math.PI)
  const ring = (reach: number) => {
    let [light, open, looked] = [0, 0, 0]
    for (let turn = 0; turn < turns; turn += 1) {
      const angle = (turn / turns) * 2 * Math.PI
      const [column, row] = [Math.round(x + Math.cos(angle) * reach), Math.round(y + Math.sin(angle) * reach)]
      if (column < 0 || row < 0 || column >= wide || row >= high) continue
      const at = row * wide + column
      light += Math.min(rgb[at * 3]!, rgb[at * 3 + 1]!, rgb[at * 3 + 2]! * 1.15)
      open += sky[at]!
      looked += 1
    }
    return { light: light / Math.max(1, looked), open: open / Math.max(1, looked) }
  }
  const beside = ring(radius * 1.8 + 2)
  if (beside.open < 0.35 || beside.light < ring(radius * 4 + 10).light + 12) return undefined
  const way: Vector = [(x + 0.5 - wide / 2) / focal, (high / 2 - y - 0.5) / focal, -1]
  const [toRight, toUp, toUs] = unit([dot(right, way), dot(up, way), -dot(ahead, way)])
  return [toRight, Math.max(0.05, toUp), toUs] as const
}

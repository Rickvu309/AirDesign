import { type Grid, stretched } from "./grid.ts"

export type Kinds = {
  readonly ground: Float32Array
  readonly water: Float32Array
  readonly table: Float32Array
  readonly sky: Float32Array
  readonly alive: Float32Array
}

const kindsNamed = 6
const surelySky = 0.6

export function kindsOf(shares: Float32Array, patches: Grid, size: Grid): Kinds {
  const grown = (kind: number) =>
    stretched((column, row) => shares[(row * patches.wide + column) * kindsNamed + kind]!, patches, size)
  return { ground: grown(1), water: grown(2), table: grown(3), sky: grown(4), alive: grown(5) }
}

export function openSky(sky: Float32Array, wide: number): Uint8Array {
  const open = new Uint8Array(sky.length)
  const next: number[] = []
  const reach = (at: number) => {
    if (at < 0 || at >= sky.length || open[at] === 1 || sky[at]! <= surelySky) return
    open[at] = 1
    next.push(at)
  }
  for (let column = 0; column < wide; column += 1) reach(column)
  for (let at = next.pop(); at !== undefined; at = next.pop()) {
    if (at % wide > 0) reach(at - 1)
    if (at % wide < wide - 1) reach(at + 1)
    reach(at - wide)
    reach(at + wide)
  }
  return open
}

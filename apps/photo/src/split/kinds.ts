export type Bitmap = { readonly rgb: Uint8Array; readonly width: number; readonly height: number }
export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Rgb = readonly [number, number, number]

export type Line = { readonly box: Box; readonly text: string; readonly sure: number; readonly weakest: number }

export type Fill =
  | { readonly kind: "flat"; readonly rgb: Rgb }
  | { readonly kind: "slope"; readonly at: Rgb; readonly across: Rgb; readonly down: Rgb }

export type Shade = {
  readonly rgb: Rgb
  readonly strength: number
  readonly blur: number
  readonly down: number
}
export type Edge = { readonly rgb: Rgb; readonly thick: number; readonly dashed: boolean }
export type Plate = {
  readonly box: Box
  readonly radius: readonly [number, number, number, number]
  readonly fill: Fill
  readonly edge: Edge | null
  readonly shade: Shade | null
}

export const apart = (a: ArrayLike<number>, at: number, b: ArrayLike<number>, bt: number): number =>
  Math.max(Math.abs(a[at]! - b[bt]!), Math.abs(a[at + 1]! - b[bt + 1]!), Math.abs(a[at + 2]! - b[bt + 2]!))

export const middleOf = (values: number[]): number => {
  values.sort((a, b) => a - b)
  return values[values.length >> 1] ?? 0
}

export function commonest(rgb: Uint8Array, cells: Iterable<number>): Rgb {
  const counts = new Map<number, [number, number, number, number]>()
  let best: [number, number, number, number] = [0, 0, 0, 0]
  for (const cell of cells) {
    const [r, g, b] = [rgb[cell * 3]!, rgb[cell * 3 + 1]!, rgb[cell * 3 + 2]!]
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2)
    let own = counts.get(key)
    if (own === undefined) counts.set(key, (own = [0, 0, 0, 0]))
    own[0] += 1
    own[1] += r
    own[2] += g
    own[3] += b
    if (own[0] > best[0]) best = own
  }
  const count = Math.max(1, best[0])
  return [Math.round(best[1] / count), Math.round(best[2] / count), Math.round(best[3] / count)]
}

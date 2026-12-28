import { inside } from "./drawn.ts"
import { apart, type Bitmap, type Plate } from "./kinds.ts"

const seen = 30
const same = 6
const mostHidden = 0.3
const mostUnclean = 0.6
const deep = 2
const [close, far] = [2, 4]
const samples = 240

type Spot = readonly [x: number, y: number]

function edgeOf({ box, radius, edge }: Plate): readonly { readonly at: Spot; readonly out: Spot }[] {
  const [left, top] = [box.x + box.w / 2, box.y + box.h / 2]
  const thick = edge?.thick ?? 0
  return Array.from({ length: samples }, (_, each) => {
    const turn = (each / samples) * 4
    const along = (turn % 1) * 2 - 1
    const [across, down] = (
      [
        [along, -1],
        [1, along],
        [-along, 1],
        [-1, -along],
      ] as const
    )[Math.floor(turn)]!
    let share = 1
    while (
      share > 0.5 &&
      inside(box, radius, left + (across * share * box.w) / 2, top + (down * share * box.h) / 2) < 0
    )
      share -= 0.01
    const at = [left + (across * share * box.w) / 2, top + (down * share * box.h) / 2] as const
    const long = Math.hypot(at[0] - left, at[1] - top) || 1
    const out = [(at[0] - left) / long, (at[1] - top) / long] as const
    return { at: [at[0] - out[0] * thick, at[1] - out[1] * thick] as const, out }
  })
}

function measured(bare: Bitmap, drawn: Bitmap, plate: Plate): readonly [hidden: number, around: number] {
  const { rgb, width, height } = bare
  const cell = ({ at, out }: { readonly at: Spot; readonly out: Spot }, by: number) => {
    const [x, y] = [Math.floor(at[0] + out[0] * by), Math.floor(at[1] + out[1] * by)]
    return x < 0 || y < 0 || x >= width || y >= height ? -1 : (y * width + x) * 3
  }
  const odd = (at: number) => at >= 0 && apart(rgb, at, drawn.rgb, at) > seen
  let [hidden, around] = [0, 0]
  const thick = plate.edge?.thick ?? 0
  for (const spot of edgeOf(plate)) {
    if (odd(cell(spot, -deep))) hidden += 1
    const [near, next] = [cell(spot, thick + close), cell(spot, thick + far)]
    if (odd(near) && odd(next) && apart(rgb, near, rgb, next) < same) around += 1
  }
  return [hidden / samples, around / samples]
}

export function isPartOfDrawing(bare: Bitmap, drawn: Bitmap, plate: Plate): boolean {
  const [hidden, around] = measured(bare, drawn, plate)
  return hidden > mostHidden || hidden + around > mostUnclean
}

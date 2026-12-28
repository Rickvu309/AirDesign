import type { Cut } from "./faces.ts"
import type { Bitmap, Box, Fill } from "./kinds.ts"
import { type Layer, layersOf } from "./layers.ts"
import { sharper } from "./looks.ts"
import { crisp } from "./pieces.ts"
import { see } from "./split.ts"
import type { Trouble } from "./trouble.ts"
import type { TextRuns } from "./words.ts"

export type SplitRuns = { readonly runs: TextRuns; readonly cuts: readonly Cut[] }
export type Split = {
  readonly width: number
  readonly height: number
  readonly clear: boolean
  readonly trouble?: Trouble
  readonly layers: readonly Layer[]
}

const mostSide = 2_200
const tall = 2.6

function isLarge({ width, height }: Bitmap): boolean {
  const [short, long] = [Math.min(width, height), Math.max(width, height)]
  return (long > tall * short ? short : long) > mostSide
}

function halved({ rgb, width, height }: Bitmap): Bitmap {
  const [w, h] = [width >> 1, height >> 1]
  const out = new Uint8Array(w * h * 3)
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1)
      for (let part = 0; part < 3; part += 1) {
        const at = (2 * y * width + 2 * x) * 3 + part
        const sum = rgb[at]! + rgb[at + 3]! + rgb[at + width * 3]! + rgb[at + width * 3 + 3]!
        out[(y * w + x) * 3 + part] = (sum + 2) >> 2
      }
  return { rgb: out, width: w, height: h }
}

const wider = ({ x, y, w, h }: Box, by: number): Box => ({ x: x * by, y: y * by, w: w * by, h: h * by })

const stretched = (fill: Fill, by: number): Fill =>
  fill.kind === "flat"
    ? fill
    : {
        ...fill,
        across: fill.across.map((each) => each / by) as unknown as Fill["across" & keyof Fill],
        down: fill.down.map((each) => each / by) as unknown as Fill["down" & keyof Fill],
      }

function grown(layer: Layer, by: number): Layer {
  const box = wider(layer.box, by)
  if (layer.kind === "picture") return layer
  if (layer.kind === "words")
    return {
      ...layer,
      box,
      size: layer.size * by,
      tracking: layer.tracking * by,
      pitch: layer.pitch * by,
      baseline: layer.baseline * by,
    }
  const { radius, edge, shade, fill } = layer
  return {
    ...layer,
    box,
    fill: stretched(fill, by),
    radius: radius.map((each) => each * by) as unknown as typeof radius,
    edge: edge === null ? null : { ...edge, thick: edge.thick * by },
    shade: shade === null ? null : { ...shade, blur: shade.blur * by, down: shade.down * by },
  }
}

const edge = 8
const [white, black] = [255, 16]
const pale = 170

type Shown = Bitmap & { readonly opacity: Uint8Array | undefined }

function onGround({ rgb, width, height }: Bitmap, opacity: Uint8Array): Bitmap {
  let [light, solid] = [0, 0]
  for (let at = 0; at < opacity.length; at += 1) {
    light += (opacity[at]! * (rgb[at * 3]! + rgb[at * 3 + 1]! + rgb[at * 3 + 2]!)) / 3
    solid += opacity[at]!
  }
  const ground = solid < 0.5 * white * opacity.length && light > pale * solid ? black : white
  const [w, h] = [width + 2 * edge, height + 2 * edge]
  const out = new Uint8Array(w * h * 3).fill(ground)
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const [from, to] = [y * width + x, ((y + edge) * w + x + edge) * 3]
      const own = opacity[from]! / white
      for (let part = 0; part < 3; part += 1)
        out[to + part] = Math.round(ground + (rgb[from * 3 + part]! - ground) * own)
    }
  return { rgb: out, width: w, height: h }
}

function moved(layer: Layer, by: number): Layer {
  const box = { ...layer.box, x: layer.box.x - by, y: layer.box.y - by }
  if (layer.kind === "words") return { ...layer, box, baseline: layer.baseline - by }
  if (layer.kind === "picture" || layer.fill.kind === "flat") return { ...layer, box }
  const { fill } = layer
  const at = fill.at.map(
    (each, part) => each + (fill.across[part]! + fill.down[part]!) * by,
  ) as unknown as typeof fill.at
  return { ...layer, box, fill: { ...fill, at } }
}

export async function splitIn(
  { opacity, ...picture }: Shown,
  { runs, cuts }: SplitRuns,
  said: readonly string[],
): Promise<Split> {
  const full = opacity === undefined ? picture : onGround(picture, opacity)
  const by = isLarge(full) ? 2 : 1
  const first = await see(by === 1 ? full : halved(full), runs, cuts, said, full)
  const seen = by === 1 ? first : { ...first, texts: sharper(full, first.texts, cuts, by) }
  const layers = layersOf(seen).map((layer) => {
    if (by === 1) return layer
    return layer.kind === "picture" ? { ...layer, ...crisp(layer.piece, by, full, seen) } : grown(layer, by)
  })
  const { width, height } = picture
  const { trouble } = seen
  if (opacity === undefined)
    return { width, height, clear: false, ...(trouble === undefined ? {} : { trouble }), layers }
  return { width, height, clear: true, layers: layers.map((layer) => moved(layer, edge)) }
}

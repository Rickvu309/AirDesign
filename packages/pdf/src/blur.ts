import * as doom from "@airdesign/doom"
import type { Matrix } from "./content.js"
import { opsBounds } from "./gradients.js"
import type { PdfInput, PdfSlide } from "./input.js"
import type { Pixels } from "./pixels.js"
import { blur, emptyGrid, type Grid, like } from "./raster.js"
import { reachOf } from "./shadows.js"
import { pathOps } from "./svg-path.js"
import { inkLeft } from "./text.js"
import { multiply, unflipped } from "./walk.js"

type Resolved = doom.Resolved
type Point = { readonly x: number; readonly y: number }
type Area = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type Softened<Kept> = { readonly slides: readonly PdfSlide[]; readonly pictures: ReadonlyMap<string, Kept> }
export type Allowance = { pixels: number; pictures: number }

const sharpest = 2
const boxPixels = 9
const pixelsPerDeviation = (4 * boxPixels) / (3 * Math.sqrt(2 * Math.PI))
const largestPicture = 1_500_000
const pixelsPerSlide = 5_000_000
const pixelsPerFile = 3_000_000
const none: readonly [0, 0, 0, 0] = [0, 0, 0, 0]

function deviationOf(node: Resolved): number {
  const layer = node.effects.find((effect) => effect.kind === "layerBlur")
  return layer !== undefined && "radius" in layer ? layer.radius / 2 : 0
}

const picturesIn = (nodes: readonly Resolved[], flat?: ReadonlySet<Resolved>): number =>
  nodes.reduce(
    (sum, node) =>
      node.mask ? sum : sum + (deviationOf(node) > 0 || flat?.has(node) ? 1 : 0) + picturesIn(node.children, flat),
    0,
  )

const holdsBlur = (node: Resolved): boolean => picturesIn([node]) > 0

const cornersOf = ({ x, y, w, h }: Area): Point[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
]

const grown = ({ x, y, w, h }: Area, by: number): Area => ({ x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by })

function around(points: readonly Point[]): Area {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

function overlap(a: Area, b: Area): Area {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y }
}

const placed = (matrix: Matrix, area: Area) => cornersOf(area).map((corner) => doom.applyMatrix(matrix, corner))

const insideOf = (matrix: Matrix, { fit }: Resolved["box"]): Matrix =>
  fit === undefined ? matrix : multiply(matrix, [1, 0, 0, 1, -fit.origin.x, -fit.origin.y])

function paintedArea(node: Resolved): Area {
  const { box, stroke, geometry } = node
  const flip = doom.artMatrix(doom.identityMatrix, { ...box, x: 0, y: 0, rotation: 0 })
  const own = { x: 0, y: 0, w: box.w, h: box.h }
  const outlines = geometry?.kind === "path" || geometry?.kind === "line" ? doom.outlineOf(node).stroke : []
  const strokeReach = stroke === null || node.strokes.length === 0 ? 0 : 4 * stroke.weight
  const shadowReach = node.effects.map((effect) =>
    "color" in effect
      ? Math.max(Math.abs(effect.x), Math.abs(effect.y)) + Math.abs(effect.spread) + reachOf(effect)
      : 0,
  )
  const body = [own, ...outlines.flatMap((d) => opsBounds(pathOps(d)) ?? [])].flatMap((area) =>
    placed(flip, grown(area, 2 + strokeReach + Math.max(0, ...shadowReach))),
  )
  const words = (node.text?.lines ?? []).flatMap((line) => {
    const runs = [...line.runs, ...(line.label === undefined ? [] : [line.label.run])]
    const left = Math.min(line.x, inkLeft(line), line.label?.x ?? line.x)
    const right = Math.max(line.x + line.w, inkLeft(line) + line.ink)
    const size = Math.max(0, ...runs.map((run) => run.size))
    return cornersOf(grown({ x: left, y: line.y, w: right - left, h: line.h }, size))
  })
  const within = insideOf(doom.identityMatrix, box)
  const children = node.clip
    ? []
    : node.children.flatMap((child) => {
        const area = grown(paintedArea(child), 3 * deviationOf(child))
        return placed(doom.artMatrix(within, unflipped(child.box)), area)
      })
  return around([...body, ...words, ...children])
}

function soften(shot: Pixels, step: number, grid: Grid, deviation: number): Pixels {
  const { width, height } = grid
  const held = Array.from({ length: 4 }, () => new Float32Array(width * height)) as [
    Float32Array,
    Float32Array,
    Float32Array,
    Float32Array,
  ]
  const [red, green, blue, cover] = held
  for (let y = 0, from = 0; y < shot.height; y += 1) {
    const row = Math.floor(y / step) * width
    for (let x = 0; x < shot.width; x += 1, from += 4) {
      const alpha = shot.rgba[from + 3]!
      if (alpha === 0) continue
      const to = row + Math.floor(x / step)
      red[to]! += (shot.rgba[from]! * alpha) / 255
      green[to]! += (shot.rgba[from + 1]! * alpha) / 255
      blue[to]! += (shot.rgba[from + 2]! * alpha) / 255
      cover[to]! += alpha
    }
  }
  const soft = held.map((data) => blur(like(grid, data), deviation).data)
  const alpha = soft[3]!
  const rgba = new Uint8Array(width * height * 4)
  for (let pixel = 0; pixel < alpha.length; pixel += 1) {
    const over = alpha[pixel]!
    rgba[pixel * 4 + 3] = Math.round(over / (step * step))
    if (over > 0)
      for (let at = 0; at < 3; at += 1)
        rgba[pixel * 4 + at] = Math.min(255, Math.round((soft[at]![pixel]! * 255) / over))
  }
  return { width, height, rgba }
}

function maskedFrame(mask: Resolved, children: readonly Resolved[]): Resolved {
  const { w, h } = mask.box
  const area = around(placed(doom.artMatrix(doom.identityMatrix, mask.box), { x: 0, y: 0, w, h }))
  const fit = { origin: { x: area.x, y: area.y }, pivot: { x: area.w / 2, y: area.h / 2 } }
  return {
    ...mask,
    type: "frame",
    box: { ...area, rotation: 0, flipH: false, flipV: false, fit },
    opacity: 1,
    fills: [],
    strokes: [],
    stroke: null,
    radius: none,
    effects: [],
    geometry: null,
    text: null,
    clip: true,
    mask: false,
    children: [mask, ...children],
  }
}

function flattened(nodes: readonly Resolved[], flat: Set<Resolved>): readonly Resolved[] {
  const runs: { readonly mask?: Resolved; readonly under: Resolved[] }[] = [{ under: [] }]
  for (const node of nodes)
    if (node.mask) runs.push({ mask: node, under: [] })
    else runs.at(-1)!.under.push(node)
  return runs.flatMap(({ mask, under }) => {
    if (mask !== undefined && under.some(holdsBlur)) {
      const frame = maskedFrame(mask, under)
      flat.add(frame)
      return [frame]
    }
    const open = under.map((node) =>
      deviationOf(node) > 0 ? node : { ...node, children: flattened(node.children, flat) },
    )
    return mask === undefined ? open : [mask, ...open]
  })
}

export async function softened<Kept>(
  input: PdfInput,
  write: (layer: PdfInput, left: Allowance) => Promise<Uint8Array>,
  keep: (pixels: Pixels) => Promise<Kept>,
  { flatMasks = false, shared }: { readonly flatMasks?: boolean; readonly shared?: Allowance | undefined } = {},
): Promise<Softened<Kept>> {
  const pictures = new Map<string, Kept>()
  const flat = new Set<Resolved>()
  const page = { x: 0, y: 0, ...input.size }

  async function picture(node: Resolved, matrix: Matrix, left: Allowance): Promise<Resolved | null> {
    const deviation = deviationOf(node)
    const margin = 3 * deviation
    const seen = grown(around(placed(doom.invertMatrix(matrix), page)), margin)
    const area = grown(overlap(paintedArea(node), seen), margin)
    if (area.w <= 2 * margin || area.h <= 2 * margin) {
      left.pictures -= picturesIn([node], flat)
      return null
    }
    const most = Math.min(largestPicture, left.pixels / left.pictures)
    const scale = Math.min(sharpest, pixelsPerDeviation / deviation, Math.sqrt(most / (area.w * area.h)))
    const grid = emptyGrid(area.x, area.y, area.w, area.h, scale)
    const { width, height } = grid
    left.pixels -= width * height
    left.pictures -= 1
    const size = { w: width / scale, h: height / scale }
    const step = Math.max(1, Math.min(Math.ceil(1 / scale), Math.floor(Math.sqrt((2 * most) / (width * height)))))
    const plain: Resolved = {
      ...node,
      box: { ...node.box, x: -area.x, y: -area.y, rotation: 0 },
      opacity: 1,
      effects: node.effects.filter((effect) => effect.kind !== "layerBlur"),
    }
    const slides = [{ id: "", name: "", nodes: [plain], background: [] }]
    const pdf = await write({ ...input, size, paper: undefined, slides }, left)
    const asset = `blur:${node.id}`
    pictures.set(asset, await keep(soften(await input.raster(pdf, size, scale * step), step, grid, deviation)))
    return {
      ...node,
      id: asset,
      type: "shape",
      box: { x: area.x, y: area.y, ...size, rotation: 0, flipH: false, flipV: false },
      opacity: 1,
      fills: [{ kind: "image", asset, fit: "fill", opacity: node.opacity }],
      strokes: [],
      stroke: null,
      radius: none,
      effects: [],
      geometry: null,
      text: null,
      clip: false,
      children: [],
    }
  }

  async function each(nodes: readonly Resolved[], parent: Matrix, left: Allowance): Promise<readonly Resolved[]> {
    const out: Resolved[] = []
    for (const node of nodes) {
      if (!holdsBlur(node)) {
        out.push(node)
        continue
      }
      const matrix = doom.artMatrix(parent, unflipped(node.box))
      if (deviationOf(node) === 0 && !flat.has(node)) {
        out.push({ ...node, children: await each(node.children, insideOf(matrix, node.box), left) })
        continue
      }
      const shown = await picture(node, matrix, left)
      const { fit: _, ...box } = node.box
      out.push({
        ...node,
        type: "frame",
        box: { ...box, flipH: false, flipV: false },
        opacity: 1,
        fills: [],
        strokes: [],
        stroke: null,
        effects: [],
        geometry: null,
        text: null,
        clip: false,
        children: shown === null ? [] : [shown],
      })
    }
    return out
  }

  const blurred = input.slides.filter(({ nodes }) => nodes.some(holdsBlur)).length
  const slides: PdfSlide[] = []
  for (const slide of input.slides) {
    if (!slide.nodes.some(holdsBlur)) {
      slides.push(slide)
      continue
    }
    const nodes = flatMasks ? flattened(slide.nodes, flat) : slide.nodes
    const left = shared ?? { pixels: pixelsPerSlide + pixelsPerFile / blurred, pictures: picturesIn(nodes, flat) }
    slides.push({ ...slide, nodes: await each(nodes, doom.identityMatrix, left) })
  }
  return { slides, pictures }
}

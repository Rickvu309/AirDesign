import { embeddedPngLimits } from "@airdesign/doom"
import { BlockPropertyError, type TemplateNode, drawBlock, fixedFacts } from "../../tree/index.js"
import { arrange, type Labels } from "./callouts.js"
import { fitted } from "./studio-png.js"
import { rasterize, reduce } from "./studio-raster.js"
import type { Studio } from "./studio-scene.js"
import { shortDigest } from "./stored-mesh.js"
import type { Flat } from "./camera.js"
import { type Reach, extremes, inside, markOut } from "./studio-dimensions.js"
import type { Measure } from "./studio-measure.js"

type Room = {
  w: number
  h: number
  pad: number
  labels: Labels
  dimensions?: { sizes: readonly (readonly [number, number])[]; reach: Reach }
}

function compose(
  { pins, low, high }: Omit<ReturnType<typeof rasterize>, "bitmap">,
  room: Room,
  measures: readonly Measure[],
) {
  const centre: Flat = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2]
  const lay = (drawing: readonly Flat[]) =>
    arrange(
      drawing,
      pins.map((p) => p.point),
      pins.map((p) => p.on),
      room,
      {
        ...room.labels,
        heights: pins.map((p) => room.labels.heights[p.at]!),
      },
    )
  const marked = room.dimensions
  const first = lay([low, high])
  const widened = (() => {
    if (!marked || !measures.length) return first
    const [zero, one] = [first.place([0, 0]), first.place([1, 0])]
    const scale = one[0] - zero[0]
    const drawn = extremes(markOut(measures, first.place, centre, marked.sizes, marked.reach))
    return lay([low, high, ...drawn.map(([px, py]): Flat => [(px - zero[0]) / scale, (py - zero[1]) / scale])])
  })()
  const { place, callouts } = widened
  const [x, y] = place(low),
    [right, bottom] = place(high)
  const picture = { x, y, w: right - x, h: bottom - y }
  const marks =
    marked && measures.length
      ? inside(
          markOut(measures, place, centre, marked.sizes, marked.reach),
          room,
          picture,
          marked.reach.edge,
          marked.reach.gap,
        )
      : []
  return { callouts, marks, x, y, right, bottom }
}

type Quality = "drag" | "view" | "print"

function loaded(scene: Studio): Studio {
  const [lost] = scene.missing
  if (lost)
    throw new BlockPropertyError(
      "parts",
      `figure: ${lost.name}: its stored model ${shortDigest(lost.sha256)} is not loaded, so the figure keeps its last drawing. Give the mesh as data from importModel`,
    )
  return scene
}

export function drawStudio(scene: Studio, quality: "drag" | "view"): ReturnType<typeof live>
export function drawStudio(scene: Studio, quality: "print"): ReturnType<typeof printed>
export function drawStudio(scene: Studio, quality: Quality): ReturnType<typeof live> | ReturnType<typeof printed>
export function drawStudio(scene: Studio, quality: Quality) {
  return quality === "print" ? printed(loaded(scene)) : live(scene, quality)
}

function live(scene: Studio, quality: "drag" | "view") {
  const { bitmap, pins, low, high } = rasterize(scene, quality)
  return {
    kind: "live" as const,
    bitmap,
    pins,
    low,
    high,
    camera: scene.camera,
    apart: scene.apart,
    labels: scene.pins,
    lit: scene.pins.flatMap(({ on }) => (scene.lit(on) ? [on] : [])),
    measures: scene.measures,
  }
}

export function placeStudio(drawn: ReturnType<typeof live>, room: Room) {
  const { x, y, right, bottom } = compose(drawn, room, drawn.measures)
  return {
    pieces: [],
    camera: drawn.camera,
    apart: drawn.apart,
    bitmap: { ...drawn.bitmap, x, y, w: right - x, h: bottom - y },
  }
}

function print(scene: Studio) {
  const { bitmap, ...layout } = rasterize(scene, "print")
  return { asset: fitted(bitmap, embeddedPngLimits.chars, reduce), ...layout }
}

const printed = (scene: Studio) => ({
  kind: "print" as const,
  key: scene.key,
  labels: scene.pins,
  lit: scene.pins.flatMap(({ on }) => (scene.lit(on) ? [on] : [])),
  measures: scene.measures,
  ...print(scene),
})

const isPrint = (drawn: unknown): drawn is ReturnType<typeof printed> =>
  typeof drawn === "object" && drawn !== null && "kind" in drawn && drawn.kind === "print"

type Printed = Omit<ReturnType<typeof printed>, "kind" | "key">

const saved = new Map<string, Printed>()
const used = new Set<string>()

function keep(key: string, view: Printed) {
  saved.delete(key)
  if (saved.size >= fixedFacts.drawingsKeptPerBlock) saved.delete(saved.keys().next().value!)
  saved.set(key, view)
}

function use(key: string) {
  used.delete(key)
  if (used.size >= fixedFacts.drawingsKeptPerBlock) used.delete(used.keys().next().value!)
  used.add(key)
}

export const studioPrints = {
  taken: (): (readonly [string, Printed])[] => {
    const all = [...used].flatMap((key) => {
      const view = saved.get(key)
      return view === undefined ? [] : [[key, view] as const]
    })
    used.clear()
    return all
  },
  kept: (prints: readonly (readonly [string, Printed])[]) => {
    for (const [key, view] of prints) keep(key, view)
  },
}

export function keepStudio(drawn: unknown) {
  if (!isPrint(drawn)) return
  const { kind: _kind, key, ...kept } = drawn
  if (!saved.has(key)) keep(key, kept)
}

export function keptStudio(raw: Readonly<Record<string, unknown>>) {
  const key = JSON.stringify(raw)
  const kept = saved.get(key)
  return kept && { key, pins: kept.labels, lit: (on: string) => kept.lit.includes(on), measures: kept.measures }
}

export function paintStudio(scene: Studio | NonNullable<ReturnType<typeof keptStudio>>, room: Room) {
  if ("missing" in scene) loaded(scene)
  if (!saved.has(scene.key) && "faces" in scene) keepStudio(printed(scene))
  use(scene.key)
  const view = saved.get(scene.key)!
  const { asset } = view
  const { callouts, marks, x, y, right, bottom } = compose(view, room, view.measures)
  const layer: TemplateNode = drawBlock({
    type: "shape",
    name: "Model",
    props: {
      geometry: { kind: "rect" },
      plot: { x: [x, right], y: [room.h - bottom, room.h - y] },
      fills: [{ kind: "image", fit: "fill", asset }],
    },
  })
  return { w: room.w, h: room.h, callouts, marks, layers: [layer], count: 1, fits: true }
}

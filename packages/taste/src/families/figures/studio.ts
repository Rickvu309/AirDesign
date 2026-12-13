import { embeddedPngLimits } from "@airdesign/doom"
import { type TemplateNode, counts, drawBlock, fixedFacts } from "../../tree/index.js"
import { arrange, type Labels } from "./callouts.js"
import { encoded } from "./studio-png.js"
import { rasterize, reduce } from "./studio-raster.js"
import type { Studio } from "./studio-scene.js"

type Room = { w: number; h: number; pad: number; labels: Labels }

function compose({ pins, low, high }: Omit<ReturnType<typeof rasterize>, "bitmap">, room: Room) {
  const { place, callouts } = arrange(
    [low, high],
    pins.map((p) => p.point),
    pins.map((p) => p.on),
    room,
    {
      ...room.labels,
      heights: pins.map((p) => room.labels.heights[p.at]!),
    },
  )
  const [x, y] = place(low),
    [right, bottom] = place(high)
  return { callouts, x, y, right, bottom }
}

export function liveStudio(scene: Studio, room: Room, rough: boolean) {
  const view = rasterize(scene, rough ? "drag" : "view")
  const { x, y, right, bottom } = compose(view, room)
  return {
    pieces: [],
    camera: scene.camera,
    apart: scene.apart,
    bitmap: { ...view.bitmap, x, y, w: right - x, h: bottom - y },
  }
}

const fitting = counts({ minimumShrink: 1.15 })

function print(scene: Studio) {
  const { bitmap, ...layout } = rasterize(scene, "print")
  let picture = bitmap
  let asset = encoded(picture)
  while (asset.length > embeddedPngLimits.chars) {
    picture = reduce(picture, Math.max(fitting.minimumShrink, Math.sqrt(asset.length / embeddedPngLimits.chars)))
    asset = encoded(picture)
  }
  return { asset, ...layout }
}

const saved = new Map<string, ReturnType<typeof print>>()

export function paintStudio(scene: Studio, room: Room) {
  let view = saved.get(scene.key)
  if (!view) {
    view = print(scene)
    if (saved.size >= fixedFacts.drawingsKeptPerBlock) saved.delete(saved.keys().next().value!)
    saved.set(scene.key, view)
  }
  const { asset } = view
  const { callouts, x, y, right, bottom } = compose(view, room)
  const layer: TemplateNode = drawBlock({
    type: "shape",
    name: "Model",
    props: {
      geometry: { kind: "rect" },
      plot: { x: [x, right], y: [room.h - bottom, room.h - y] },
      fills: [{ kind: "image", fit: "fill", asset }],
    },
  })
  return { w: room.w, h: room.h, callouts, layers: [layer], count: 1, fits: true }
}

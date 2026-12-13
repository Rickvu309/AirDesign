import type { shape } from "@airdesign/taste"

import { markLayers } from "./vector-path.js"

type Drawn = Exclude<ReturnType<typeof shape>, { note: string }>
type Stroke = Drawn["strokes"][number]
type Look = { fill?: unknown; stroke?: unknown; name?: unknown; opacity?: unknown }
type Box = { x: number; y: number; w: number; h: number }

const screens = { tone: 0.3, shade: 0.6 } as const

function paintOf(stroke: Stroke, look: Look, scale: number) {
  const ink = (first: unknown, second: unknown) => (first ?? second ?? "text") as string
  const color = (paint: Stroke["fill"], own: string) => (paint === "paper" ? "background" : own)
  const fills = stroke.fill ?? (stroke.stroke === undefined ? "ink" : undefined)
  const screen = (fills ?? stroke.stroke) as keyof typeof screens
  const opacity = (typeof look.opacity === "number" ? look.opacity : 1) * (screens[screen] ?? 1)
  return {
    fill: fills === undefined ? "none" : color(fills, ink(look.fill, look.stroke)),
    ...(stroke.stroke === undefined
      ? {}
      : { stroke: color(stroke.stroke, ink(look.stroke, look.fill)), strokeWidth: (stroke.width ?? 1) * scale }),
    ...(opacity === 1 ? {} : { opacity }),
  }
}

const apart = (a: Box, b: Box) => a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y

export function shapeLayers(drawn: Drawn, look: Look, scale: number) {
  const runs: { key: string; paint: ReturnType<typeof paintOf>; strokes: Stroke[]; boxes: Box[] }[] = []
  for (const stroke of drawn.strokes) {
    const [alone] = markLayers([stroke.d])
    if (!alone) return
    const paint = paintOf(stroke, look, drawn.scale * scale)
    const key = JSON.stringify(paint)
    const last = runs.at(-1)
    const filled = paint.fill !== "none"
    if (last && last.key === key && (!filled || last.boxes.every((box) => apart(box, alone.box)))) {
      last.strokes.push(stroke)
      last.boxes.push(alone.box)
    } else runs.push({ key, paint, strokes: [stroke], boxes: [alone.box] })
  }
  const layers = []
  for (const run of runs) {
    const parts = markLayers(run.strokes.map((stroke) => stroke.d))
    if (!parts.length) return
    const same = run.strokes.every((stroke) => stroke.name === run.strokes[0]!.name)
    const name = typeof look.name === "string" ? look.name : same ? run.strokes[0]!.name : drawn.kind
    for (const part of parts) layers.push({ ...part, paint: { name, ...run.paint } })
  }
  return layers
}

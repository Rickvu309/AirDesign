import { counts } from "../../tree/index.js"
import { baseVariables } from "../../variables/index.js"
import { mangaFacts as f } from "./facts.js"
import type { Stroke } from "./ink.js"
import { pointsOf } from "./outline.js"
import { type ScriptName, scriptOf } from "./scripts.js"

const band = counts({
  curve: 0.5523,
  wide: 0.62,
  reach: 0.22,
  flat: 0.12,
  long: 0.08,
  peek: 0.7,
  shift: 0.45,
  feather: 0.45,
  blurMin: 2,
  raised: 1.4,
  lift: 0.8,
})

type Bounds = { readonly minX: number; readonly maxX: number; readonly minY: number; readonly maxY: number }
type Frame = { readonly w: number; readonly h: number }

function boundsOf(d: string): Bounds | undefined {
  const points = pointsOf(d)
  if (points.length === 0) return undefined
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const [x, y] of points) {
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  return { minX, maxX, minY, maxY }
}

function ellipse(cx: number, cy: number, rx: number, ry: number) {
  const [kx, ky] = [rx * band.curve, ry * band.curve]
  const num = (value: number) => {
    const text = String(Math.round(value * f.hundredths) / f.hundredths)
    return text.startsWith("0.") ? text.slice(1) : text
  }
  const at = (x: number, y: number) => `${num(x)} ${num(y)}`
  return [
    `M${at(cx - rx, cy)}C${at(cx - rx, cy - ky)} ${at(cx - kx, cy - ry)} ${at(cx, cy - ry)}`,
    `C${at(cx + kx, cy - ry)} ${at(cx + rx, cy - ky)} ${at(cx + rx, cy)}`,
    `C${at(cx + rx, cy + ky)} ${at(cx + kx, cy + ry)} ${at(cx, cy + ry)}`,
    `C${at(cx - kx, cy + ry)} ${at(cx - rx, cy + ky)} ${at(cx - rx, cy)}Z`,
  ].join("")
}

export function groundShadow(
  strokes: readonly Stroke[],
  name: ScriptName,
  light: number,
  frame: Frame,
): Stroke | undefined {
  const soles = strokes.flatMap((stroke) => {
    if (stroke.fill === undefined || !stroke.name.endsWith("sole")) return []
    const box = boundsOf(stroke.d)
    return box === undefined ? [] : [box]
  })
  if (soles.length === 0) return undefined
  const ground = Math.max(...soles.map((sole) => sole.maxY))
  const planted = soles.filter((sole) => ground - sole.maxY <= Math.max(sole.maxY - sole.minY, 1) * band.raised)
  const contact = {
    minX: Math.min(...planted.map((sole) => sole.minX)),
    maxX: Math.max(...planted.map((sole) => sole.maxX)),
    maxY: Math.max(...planted.map((sole) => sole.maxY)),
  }
  if (contact.maxY < 0 || contact.maxY > frame.h) return undefined
  let below = contact.maxY
  for (const stroke of strokes) {
    if (stroke.fill === undefined || stroke.name.endsWith("sole")) continue
    const box = boundsOf(stroke.d)
    if (box !== undefined) below = Math.max(below, box.maxY)
  }
  const thick = Math.max(...planted.map((sole) => sole.maxY - sole.minY))
  if (below - contact.maxY > thick * band.lift) return undefined
  const rad = (light * Math.PI) / f.halfTurn
  const dropped = 1 - Math.max(0, Math.sin(rad))
  const across = contact.maxX - contact.minX
  const rx = across * (band.wide + band.reach * dropped)
  const ry = Math.max(band.blurMin, across * (band.flat + band.long * dropped))
  const cx = (contact.minX + contact.maxX) / 2 - Math.cos(rad) * across * band.shift * dropped
  const cy = contact.maxY + ry * band.peek
  const named = baseVariables["opacity.400"]
  return {
    name: "Ground shadow",
    d: ellipse(cx, cy, rx, ry),
    fill: "shade",
    color: scriptOf(name).shadow,
    opacity: typeof named === "number" ? named : 0,
    blur: Math.max(band.blurMin, Math.round(ry * band.feather)),
  }
}

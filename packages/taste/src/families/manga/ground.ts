import { counts } from "../../tree/index.js"
import { mangaFacts as f } from "./facts.js"
import type { Stroke } from "./ink.js"
import { pointsOf } from "./outline.js"
import { type ScriptName, scriptOf } from "./scripts.js"

const band = counts({
  min: 1.6,
  wide: 28,
  curve: 0.5523,
  ground: 0.48,
  flat: 0.14,
  peek: 0.15,
})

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

export function groundShadow(strokes: readonly Stroke[], name: ScriptName): Stroke | undefined {
  const script = scriptOf(name)
  let minX = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const stroke of strokes) {
    if (stroke.fill === undefined) continue
    for (const [x, y] of pointsOf(stroke.d)) {
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
  }
  if (!Number.isFinite(maxY) || maxX - minX < band.wide) return undefined
  const rx = (maxX - minX) * band.ground
  const ry = Math.max(band.min, rx * band.flat)
  return {
    name: "Ground shadow",
    d: ellipse((minX + maxX) / 2, maxY + ry * band.peek, rx, ry),
    fill: "shade",
    color: script.shadow,
  }
}

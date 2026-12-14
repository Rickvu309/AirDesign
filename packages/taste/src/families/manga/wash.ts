import { combinePaths } from "@airdesign/doom"
import { counts } from "../../tree/index.js"
import { mangaFacts as f } from "./facts.js"
import { type Stroke, mapped } from "./ink.js"
import { fine, pointsOf } from "./outline.js"
import { type ScriptName, scriptOf } from "./scripts.js"

const band = counts({
  share: 0.022,
  min: 1.6,
  max: 4.2,
  traced: 8,
  wide: 28,
  sky: 0.22,
  cloth: 0.35,
  curve: 0.5523,
  ground: 0.48,
  flat: 0.14,
  peek: 0.15,
  radix: 16,
  cut: 3,
})
const black = "#".concat("000000")
const skin = "#".concat("F3EEE6")
const lit = new Set(["Head", "Neck", "Chest", "Hips", "Hair", "Hair front", "Hair back"])

const channel = (hex: string, at: number) => Number.parseInt(hex.slice(1 + at * 2, band.cut + at * 2), band.radix)
const mix = (from: string, to: string, t: number) => {
  const byte = (at: number) => Math.round(channel(from, at) + (channel(to, at) - channel(from, at)) * t)
  const text = (value: number) => value.toString(band.radix).padStart(2, "0")
  return `#${text(byte(0))}${text(byte(1))}${text(byte(2))}`.toUpperCase()
}

function span(d: string, light: number) {
  const points = pointsOf(d)
  if (points.length === 0) return 0
  const rad = (light * Math.PI) / f.halfTurn
  const [ax, ay] = [Math.cos(rad), -Math.sin(rad)]
  const proj = points.map(([x, y]) => x * ax + y * ay)
  return Math.max(...proj) - Math.min(...proj)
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

function groundOf(strokes: readonly Stroke[], script: ReturnType<typeof scriptOf>): Stroke | undefined {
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

function rimOf(d: string, light: number, width: number) {
  const rad = (light * Math.PI) / f.halfTurn
  const moved = mapped(d, (x, y) => [x - Math.cos(rad) * width, y + Math.sin(rad) * width])
  return combinePaths("subtract", [d, moved], fine)
}

export function wash(strokes: readonly Stroke[], name: ScriptName, light: number): readonly Stroke[] {
  const script = scriptOf(name)
  const out: Stroke[] = []
  for (const stroke of strokes) {
    const color =
      stroke.fill === "shade"
        ? script.shadow
        : stroke.fill === "ink"
          ? black
          : stroke.fill === "tone"
            ? mix(script.base, script.shadow, band.cloth)
            : stroke.fill === "paper"
              ? mix(skin, script.skyTop, band.sky)
              : stroke.stroke === undefined
                ? undefined
                : black
    out.push(color === undefined ? stroke : { ...stroke, color })
    if (stroke.fill === undefined || !lit.has(stroke.name)) continue
    const wide = span(stroke.d, light)
    if (wide < band.wide) continue
    const rim = rimOf(stroke.d, light, Math.min(band.max, Math.max(band.min, wide * band.share)))
    if (rim.length > band.traced) out.push({ name: `${stroke.name} rim`, d: rim, fill: "paper", color: script.rim })
  }
  const shadow = groundOf(strokes, script)
  return shadow === undefined ? out : [shadow, ...out]
}

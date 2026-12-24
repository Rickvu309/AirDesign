import * as doom from "@airdesign/doom"

import { boxMatrix } from "./svg-outline.js"
import { type Gradient, gradientPaint, type Painted, type Rect } from "./svg-paint.js"
import { colorOf, leave, measure, referred, refuse, share, type SvgSheet, type Tag, turned } from "./svg-sheet.js"

const mostStops = 256

function gradientOf(sheet: SvgSheet, tag: Tag, matrix: doom.Matrix, own: Rect): Gradient | undefined {
  const chain = [tag]
  for (let next = tag; next.look.href !== undefined;) {
    next = referred(sheet, next, next.look.href, ["linearGradient", "radialGradient"], "href")
    if (chain.includes(next))
      return refuse(sheet.at, tag, "Its href leads back to itself. Give one gradient the stops.")
    chain.push(next)
  }
  const {
    id: _id,
    href: _href,
    ...look
  } = Object.assign({}, ...chain.toReversed().map((each) => each.look)) as Tag["look"]
  const whole = { ...tag, look }
  const holder = chain.find((each) => each.children.some((child) => child.name === "stop"))
  const count = holder?.children.length ?? 0
  if (count > mostStops)
    return refuse(sheet.at, holder, `It has ${String(count)} stops, and a gradient takes ${String(mostStops)}.`)
  let floor = 0
  const stops = (holder?.children ?? []).flatMap((stop) => {
    if (stop.name !== "stop") return []
    floor = Math.max(floor, share(sheet, stop, "offset", stop.look.offset ?? "0"))
    const ink = colorOf(sheet, stop, "stop-color", stop.look["stop-color"] ?? "black", stop.look.color)
    return [
      {
        at: floor,
        color: ink.color,
        alpha: ink.alpha * share(sheet, stop, "stop-opacity"),
      },
    ]
  })
  const user = look.gradientUnits === "userSpaceOnUse"
  if (stops.length === 0 || (!user && (own.w === 0 || own.h === 0))) return undefined
  const { w, h } = sheet.area
  const size = (field: string, part: number, side: number) =>
    user ? measure(sheet, whole, field, part * side) : measure(sheet, whole, field, part, 1)
  const base = user ? matrix : doom.multiplyMatrix(matrix, boxMatrix(own))
  const held = {
    matrix: doom.multiplyMatrix(base, turned(sheet, whole, "gradientTransform")),
    spread: look.spreadMethod ?? "pad",
    stops,
  }
  if (tag.name === "linearGradient")
    return {
      ...held,
      kind: "linear",
      from: { x: size("x1", 0, w), y: size("y1", 0, h) },
      to: { x: size("x2", 1, w), y: size("y2", 0, h) },
    }
  const center = { x: size("cx", 0.5, w), y: size("cy", 0.5, h) }
  const focus = {
    x: look.fx === undefined ? center.x : size("fx", 0, w),
    y: look.fy === undefined ? center.y : size("fy", 0, h),
  }
  return {
    ...held,
    kind: "radial",
    center,
    focus,
    radius: size("r", 0.5, Math.hypot(w, h) / Math.SQRT2),
  }
}

export type Paints = ((
  tight: Rect,
  points: readonly doom.Point[],
  how?: { readonly stroked?: boolean; readonly dashed?: boolean },
) => Painted) & { readonly gradient?: Gradient }

export function paintsOf(
  sheet: SvgSheet,
  tag: Tag,
  look: Tag["look"],
  field: "fill" | "stroke",
  matrix: doom.Matrix,
  own: Rect,
): Paints | undefined {
  const raw = look[field] ?? (field === "fill" ? "black" : "none")
  const alpha = share(sheet, tag, `${field}-opacity`, look[`${field}-opacity`])
  if (raw.trim() === "none" || alpha === 0) return undefined
  if (raw.trim().startsWith("url(")) {
    const found = referred(sheet, tag, raw, ["linearGradient", "radialGradient"], field)
    const gradient = gradientOf(sheet, found, matrix, own)
    if (gradient === undefined) return undefined
    const paints: Paints = (tight, points, { stroked = false, dashed = false } = {}) => {
      const made = gradientPaint(gradient, sheet, tight, points, alpha, stroked, dashed)
      for (const note of made.lost) leave(sheet, found, note)
      return made
    }
    return Object.assign(paints, { gradient })
  }
  const ink = colorOf(sheet, tag, field, raw, look.color)
  const opacity = Math.round(ink.alpha * alpha * 1e4) / 1e4
  if (opacity === 0) return undefined
  const paint = {
    kind: "solid" as const,
    color: ink.color,
    ...(opacity < 1 ? { opacity } : {}),
  }
  return () => ({ paint, lost: [] })
}

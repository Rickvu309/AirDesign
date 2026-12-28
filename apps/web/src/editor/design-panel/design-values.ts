import * as doom from "@airdesign/doom"
import type { PanelGradient, PanelPaint } from "@/design/panel"

export const hundredths = 100
export const wholeFraction = 100_000
const degreeAngle = 60_000

const wholeCircle = 21_600_000

const panelAngle = (degrees: number) => ((Math.round(degrees * degreeAngle) % wholeCircle) + wholeCircle) % wholeCircle

type Gradient = Extract<doom.Paint, { kind: "gradient" }>
type Path = Extract<PanelGradient["shade"], { path: unknown }>["path"]

const pathOf = ({ center = doom.gradientMiddle, radius = doom.gradientMiddle }: Gradient): Path => ({
  centerX: Math.round(center.x * wholeFraction),
  centerY: Math.round(center.y * wholeFraction),
  width: Math.round(radius.x * 2 * wholeFraction),
  height: Math.round(radius.y * 2 * wholeFraction),
})

function panelPaintOf(paint: doom.Paint): PanelPaint {
  if (paint.kind === "solid") return { solid: paint.color }
  if (paint.kind === "image") return { image: paint.asset }
  const stops = paint.stops.map(({ at, color, opacity = 1 }) => ({
    pos: Math.round(at * wholeFraction),
    color,
    opacity: Math.round(opacity * wholeFraction),
  }))
  const shade =
    paint.shape === "radial"
      ? { path: pathOf(paint) }
      : {
          linear: {
            angle: panelAngle(paint.angle),
            scaled: false,
          },
        }
  return { gradient: { stops, shade, rotateWithShape: true } }
}

const isMiddle = ({ x, y }: doom.Point) => x === doom.gradientMiddle.x && y === doom.gradientMiddle.y

function placeOf(path: Path, kept: Gradient | undefined, shown: Path | undefined): Pick<Gradient, "center" | "radius"> {
  const held = kept?.shape === "radial" ? pathOf(kept) : undefined
  const { center: c = doom.gradientMiddle, radius: r = doom.gradientMiddle } = kept ?? {}
  const settled = (field: keyof Path, whole: number, stored: number) =>
    held !== undefined && (path[field] === held[field] || path[field] === shown?.[field]) ? stored : path[field] / whole
  const center = { x: settled("centerX", wholeFraction, c.x), y: settled("centerY", wholeFraction, c.y) }
  const radius = { x: settled("width", 2 * wholeFraction, r.x), y: settled("height", 2 * wholeFraction, r.y) }
  return { ...(isMiddle(center) ? {} : { center }), ...(isMiddle(radius) ? {} : { radius }) }
}

const fadeOf = (opacity: number | undefined, kept: number | undefined) => {
  if (kept !== undefined && opacity === Math.round(kept * wholeFraction)) return { opacity: kept }
  return opacity === undefined || opacity >= wholeFraction ? {} : { opacity: opacity / wholeFraction }
}

const shownPath = (shown: unknown): Path | undefined => {
  const shade = (shown as { readonly gradient?: PanelGradient } | null | undefined)?.gradient?.shade
  return shade !== undefined && "path" in shade ? shade.path : undefined
}

export function doomPaintOf(value: unknown, kept: doom.Paint | undefined, shown?: unknown): doom.Paint | null {
  if (typeof value !== "object" || value === null) return null
  const extra = {
    ...(kept?.opacity === undefined ? {} : { opacity: kept.opacity }),
  }
  if ("solid" in value) {
    const color = doom.readColor(value.solid)
    return color === undefined ? null : { kind: "solid", color, ...extra }
  }
  if ("gradient" in value) {
    const gradient = value.gradient as PanelGradient
    const held = kept?.kind === "gradient" ? kept : undefined
    const sameStops = held?.stops.length === gradient.stops.length
    const stops = gradient.stops.flatMap((stop, index) => {
      const color = doom.readColor(stop.color)
      if (color === undefined) return []
      const before = sameStops ? held.stops[index] : undefined
      const unmoved = before !== undefined && stop.pos === Math.round(before.at * wholeFraction)
      const at = unmoved ? before.at : Math.min(1, Math.max(0, stop.pos / wholeFraction))
      return [{ at, color, ...fadeOf(stop.opacity, before?.opacity) }]
    })
    if (stops.length < 2) return null
    const turn = "linear" in gradient.shade ? gradient.shade.linear.angle : 0
    const unturned = held?.shape === "linear" && turn === panelAngle(held.angle)
    const angle = unturned ? held.angle : Math.round(turn / degreeAngle)
    const place = "path" in gradient.shade ? placeOf(gradient.shade.path, held, shownPath(shown)) : {}
    return { kind: "gradient", shape: "path" in gradient.shade ? "radial" : "linear", angle, stops, ...place, ...extra }
  }
  if ("image" in value && typeof value.image === "string")
    return kept?.kind === "image" && kept.asset === value.image
      ? kept
      : { kind: "image", asset: value.image, fit: "fit", ...extra }
  return null
}

export function shownFill(fills: readonly doom.Paint[] | undefined): PanelPaint {
  const last = (fills ?? []).findLast((paint) => paint.visible !== false)
  return last === undefined ? { none: true } : panelPaintOf(last)
}

export function fillWrite(
  fills: readonly doom.Paint[] | undefined,
  value: unknown,
  shown?: unknown,
): readonly doom.Paint[] | null | undefined {
  const held = fills ?? []
  const at = held.findLastIndex((paint) => paint.visible !== false)
  const kept = at < 0 ? undefined : held[at]
  if (typeof value === "object" && value !== null && "none" in value) {
    if (at < 0) return undefined
    const rest = held.filter((_, index) => index !== at)
    return rest.length === 0 ? null : rest
  }
  const next = doomPaintOf(value, kept, shown)
  if (next === null) return undefined
  return at < 0 ? [...held, next] : held.map((paint, index) => (index === at ? next : paint))
}

export type ShownStroke = {
  readonly border: "none" | "solid" | "dash" | "dot"
  readonly color: doom.Color | undefined
}

export function shownStroke(
  strokes: readonly doom.Paint[] | undefined,
  stroke: doom.StrokeStyle | undefined,
): ShownStroke {
  const top = (strokes ?? []).findLast((paint) => paint.visible !== false)
  if (top === undefined) return { border: "none", color: undefined }
  return {
    border: stroke?.dash ?? "solid",
    color: top.kind === "solid" ? top.color : undefined,
  }
}

export const defaultStroke: doom.Paint = { kind: "solid", color: { var: "text" } }

export function strokePaintWrite(strokes: readonly doom.Paint[] | undefined, color: doom.Color): readonly doom.Paint[] {
  const held = strokes ?? []
  const at = held.findLastIndex((paint) => paint.visible !== false)
  const next: doom.Paint = { kind: "solid", color }
  return at < 0 ? [...held, next] : held.map((paint, index) => (index === at ? next : paint))
}

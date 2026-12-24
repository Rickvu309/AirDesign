import * as doom from "@airdesign/doom"
import type { PanelGradient, PanelPaint } from "@/design/panel"

export const hundredths = 100
export const wholeFraction = 100_000
const degreeAngle = 60_000

const wholeCircle = 21_600_000
const middle = 50_000

function panelPaintOf(paint: doom.Paint): PanelPaint {
  if (paint.kind === "solid") return { solid: paint.color }
  if (paint.kind === "image") return { image: paint.asset }
  const stops = paint.stops.map(({ at, ...stop }) => ({ ...stop, pos: Math.round(at * wholeFraction) }))
  const shade =
    paint.shape === "radial"
      ? { path: { kind: "circle" as const, focus: { l: middle, t: middle, r: middle, b: middle } } }
      : {
          linear: {
            angle: ((Math.round(paint.angle * degreeAngle) % wholeCircle) + wholeCircle) % wholeCircle,
            scaled: false,
          },
        }
  return { gradient: { stops, shade, rotateWithShape: true } }
}

const placeOf = ({ center, radius }: Extract<doom.Paint, { kind: "gradient" }>) => ({
  ...(center === undefined ? {} : { center }),
  ...(radius === undefined ? {} : { radius }),
})

export function doomPaintOf(value: unknown, kept: doom.Paint | undefined): doom.Paint | null {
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
    const stops = gradient.stops.flatMap((stop) => {
      const color = doom.readColor(stop.color)
      if (color === undefined) return []
      const faded = stop.opacity === undefined ? {} : { opacity: stop.opacity }
      return [{ at: Math.min(1, Math.max(0, stop.pos / wholeFraction)), color, ...faded }]
    })
    if (stops.length < 2) return null
    const radial = "path" in gradient.shade
    const angle = "linear" in gradient.shade ? Math.round(gradient.shade.linear.angle / degreeAngle) : 0
    const place = radial && kept?.kind === "gradient" ? placeOf(kept) : {}
    return { kind: "gradient", shape: radial ? "radial" : "linear", angle, stops, ...place, ...extra }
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
): readonly doom.Paint[] | null | undefined {
  const held = fills ?? []
  const at = held.findLastIndex((paint) => paint.visible !== false)
  const kept = at < 0 ? undefined : held[at]
  if (typeof value === "object" && value !== null && "none" in value) {
    if (at < 0) return undefined
    const rest = held.filter((_, index) => index !== at)
    return rest.length === 0 ? null : rest
  }
  const next = doomPaintOf(value, kept)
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

import * as hb from "harfbuzzjs/lazy"
import type { GlyphPaint, Step, Stop } from "./glyph-paint.js"

const modes: Readonly<Record<number, GlobalCompositeOperation>> = {
  1: "copy",
  4: "destination-over",
  5: "source-in",
  6: "destination-in",
  7: "source-out",
  8: "destination-out",
  9: "source-atop",
  10: "destination-atop",
  11: "xor",
  12: "lighter",
  13: "screen",
  14: "overlay",
  15: "darken",
  16: "lighten",
  17: "color-dodge",
  18: "color-burn",
  19: "hard-light",
  20: "soft-light",
  21: "difference",
  22: "exclusion",
  23: "multiply",
  24: "hue",
  25: "saturation",
  26: "color",
  27: "luminosity",
}

type Told = { readonly isForeground: boolean; readonly color: hb.Color }
const colorOf = ({ isForeground, color: { red, green, blue, alpha } }: Told) =>
  isForeground ? undefined : `rgb(${String(red)} ${String(green)} ${String(blue)} / ${String(alpha / 255)})`

const stopsOf = ({ colorStops }: hb.ColorLine): readonly Stop[] =>
  colorStops
    .map((stop) => ({ offset: stop.offset, color: colorOf(stop) }))
    .toSorted((one, other) => one.offset - other.offset)

export function glyphReader() {
  let steps: Step[] = []
  const paint = new hb.PaintFuncs()
  const back = () => steps.push({ do: "back" })
  paint.setPushTransformFunc((a, b, c, d, e, f) => steps.push({ do: "turn", matrix: [a, b, c, d, e, f] }))
  paint.setPopTransformFunc(back)
  paint.setPushClipGlyphFunc((glyph, font) => steps.push({ do: "cut", path: font.glyphToPath(glyph) }))
  paint.setPushClipRectangleFunc((left, low, right, high) =>
    steps.push({
      do: "cut",
      path: `M${String(left)} ${String(low)}H${String(right)}V${String(high)}H${String(left)}Z`,
    }),
  )
  paint.setPopClipFunc(back)
  paint.setColorFunc((isForeground, color) =>
    steps.push({ do: "fill", fill: { kind: "plain", color: colorOf({ isForeground, color }) } }),
  )
  paint.setLinearGradientFunc((line, x0, y0, x1, y1, x2, y2) => {
    const [ax, ay, bx, by] = [x1 - x0, y1 - y0, y2 - y0, x0 - x2]
    const long = bx * bx + by * by
    const share = long === 0 ? 1 : (ax * bx + ay * by) / long
    const along = long === 0 ? [x0, y0, x1, y1] : [x0, y0, x0 + bx * share, y0 + by * share]
    steps.push({ do: "fill", fill: { kind: "linear", along, stops: stopsOf(line) } })
  })
  paint.setRadialGradientFunc((line, ...circles) =>
    steps.push({ do: "fill", fill: { kind: "radial", along: circles.slice(0, 6) as number[], stops: stopsOf(line) } }),
  )
  paint.setSweepGradientFunc((line) =>
    steps.push({ do: "fill", fill: { kind: "plain", color: stopsOf(line)[0]?.color } }),
  )
  paint.setPushGroupFunc(() => steps.push({ do: "group" }))
  paint.setPopGroupFunc((mode) => steps.push({ do: "lay", mode: modes[mode] ?? "source-over" }))

  return function read(font: hb.Font, glyph: number, em: number): GlyphPaint | undefined {
    steps = []
    if (!font.paintGlyphOrFail(glyph, paint) || steps.length === 0) return undefined
    const {
      xBearing: x,
      yBearing,
      width: w,
      height,
    } = font.glyphExtents(glyph) ?? {
      xBearing: 0,
      yBearing: em,
      width: em * 1.5,
      height: -em * 1.5,
    }
    const pad = em / 32
    return { em, box: { x: x - pad, y: -yBearing - pad, w: w + pad * 2, h: pad * 2 - height }, steps }
  }
}

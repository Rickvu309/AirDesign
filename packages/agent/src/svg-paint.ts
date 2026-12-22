import { quote } from "@airdesign/taste"
import * as doom from "@airdesign/doom"

import { cssColorNames } from "./svg-color-names.js"
import {
  applied,
  identity,
  lengthOf,
  multiply,
  numbersIn,
  styleOf,
  transformOf,
  type Element,
  type Matrix,
  type Point,
  type Style,
} from "./svg-read.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type Placed = { readonly box: Box; readonly rotation: number }

export type PaintScope = {
  readonly ids: ReadonlyMap<string, Element>
  readonly sheet: (element: Element) => Style
  readonly viewport: { readonly w: number; readonly h: number }
  readonly skip: (note: string) => void
  readonly bounds: Box
  readonly matrix: Matrix
  readonly placed: Placed
  readonly backdrop?: doom.Hex
}

export type Tone = { readonly color: doom.Color; readonly alpha: number }

type Role = "fill" | "stroke"
type Ramp = { readonly t: number; readonly color: doom.Color }
type Shaped = { readonly shape: "linear" | "radial"; readonly angle: number; readonly ramp: readonly Ramp[] }

const stopLimit = 16

const clamp = (value: number) => Math.min(1, Math.max(0, value))

const hex2 = (value: number) =>
  Math.round(Math.min(255, Math.max(0, value)))
    .toString(16)
    .padStart(2, "0")

const hexOf = (parts: readonly number[]): doom.Hex => `#${parts.map(hex2).join("")}`

const black = hexOf([0, 0, 0])

function hexTone(digits: string): Tone | undefined {
  if (![3, 4, 6, 8].includes(digits.length) || !/^[0-9a-f]+$/.test(digits)) return undefined
  const long = digits.length <= 4 ? [...digits].map((digit) => digit + digit).join("") : digits
  const part = (at: number) => Number.parseInt(long.slice(at, at + 2), 16)
  return { color: hexOf([part(0), part(2), part(4)]), alpha: long.length === 8 ? part(6) / 255 : 1 }
}

const share = (part: string, whole = 1) =>
  part.endsWith("%") ? Number.parseFloat(part) / 100 : Number.parseFloat(part) / whole

const hueOf = (part: string) =>
  Number.parseFloat(part) *
  (part.endsWith("turn") ? 360 : part.endsWith("grad") ? 0.9 : part.endsWith("rad") ? 180 / Math.PI : 1)

function hslRgb(hue: number, saturation: number, lightness: number): number[] {
  const light = clamp(lightness)
  const reach = clamp(saturation) * Math.min(light, 1 - light)
  return [0, 8, 4].map((n) => {
    const k = (((n + hue / 30) % 12) + 12) % 12
    return (light - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255
  })
}

function calledTone(name: string, args: string): Tone | undefined {
  const parts = args.split(/[\s,/]+/).filter((part) => part !== "")
  if (parts.length !== 3 && parts.length !== 4) return undefined
  const [first, second, third] = parts as [string, string, string]
  const rgb =
    name === "rgb" || name === "rgba"
      ? [first, second, third].map((part) => (part.endsWith("%") ? share(part) * 255 : Number.parseFloat(part)))
      : name === "hsl" || name === "hsla"
        ? hslRgb(hueOf(first), share(second, 100), share(third, 100))
        : undefined
  const alpha = parts[3] === undefined ? 1 : share(parts[3])
  if (rgb === undefined || ![...rgb, alpha].every(Number.isFinite)) return undefined
  return { color: hexOf(rgb), alpha: clamp(alpha) }
}

export function toneOf(raw: string, style: Style): Tone | "none" | undefined {
  const value = raw.trim()
  const lower = value.toLowerCase()
  if (lower === "none") return "none"
  if (lower === "transparent") return { color: black, alpha: 0 }
  if (lower === "currentcolor") {
    const color = style.color?.trim()
    return color === undefined || color.toLowerCase() === "currentcolor"
      ? { color: { var: "text" }, alpha: 1 }
      : toneOf(color, {})
  }
  const themed = doom.namedColor(lower)
  if (themed !== undefined) return { color: themed, alpha: 1 }
  if (lower.startsWith("var(") && lower.endsWith(")")) {
    const inner = value.slice(4, -1)
    const comma = inner.indexOf(",")
    const name = (comma === -1 ? inner : inner.slice(0, comma)).trim().toLowerCase()
    const known = name.startsWith("--") ? doom.namedColor(name.slice(2)) : undefined
    if (known !== undefined) return { color: known, alpha: 1 }
    return comma === -1 ? undefined : toneOf(inner.slice(comma + 1), style)
  }
  if (lower.startsWith("#")) return hexTone(lower.slice(1))
  const open = lower.indexOf("(")
  if (open > 0 && lower.endsWith(")")) return calledTone(lower.slice(0, open).trim(), lower.slice(open + 1, -1))
  return Object.hasOwn(cssColorNames, lower) ? { color: hexOf(cssColorNames[lower]!), alpha: 1 } : undefined
}

export function fraction(raw: string | undefined): number {
  if (raw === undefined) return 1
  const value = raw.trim().endsWith("%") ? Number.parseFloat(raw) / 100 : Number.parseFloat(raw)
  return Number.isFinite(value) ? clamp(value) : 1
}

const opaque = (opacity: number) => (opacity >= 1 ? {} : { opacity })

const solid = (color: doom.Color, opacity: number): doom.Paint => ({ kind: "solid", color, ...opaque(opacity) })

const rgbOf = (color: doom.Color) => (typeof color === "string" ? doom.channels(color) : undefined)

function mixed(from: doom.Color, to: doom.Color, part: number): doom.Color {
  const [a, b] = [rgbOf(from), rgbOf(to)]
  if (a === undefined || b === undefined) return part < 0.5 ? from : to
  return hexOf(a.map((channel, at) => channel + (b[at]! - channel) * part))
}

function colorAt(ramp: readonly Ramp[], t: number): doom.Color {
  const after = ramp.findIndex((stop) => stop.t > t)
  if (after === -1) return ramp.at(-1)!.color
  if (after === 0) return ramp[0]!.color
  const [before, next] = [ramp[after - 1]!, ramp[after]!]
  return mixed(before.color, next.color, (t - before.t) / (next.t - before.t))
}

function padded(ramp: readonly Ramp[]): readonly Ramp[] {
  const snapped = ramp.map((stop) => ({
    ...stop,
    t: Math.abs(stop.t) < 1e-9 ? 0 : Math.abs(stop.t - 1) < 1e-9 ? 1 : stop.t,
  }))
  const inside = snapped.filter((stop) => stop.t >= 0 && stop.t <= 1)
  const head = snapped[0]!.t < 0 && inside[0]?.t !== 0 ? [{ t: 0, color: colorAt(snapped, 0) }] : []
  const tail = snapped.at(-1)!.t > 1 && inside.at(-1)?.t !== 1 ? [{ t: 1, color: colorAt(snapped, 1) }] : []
  return [...head, ...inside, ...tail]
}

const resampled = (ramp: readonly Ramp[]): readonly Ramp[] =>
  Array.from({ length: stopLimit }, (_, at) => ({
    t: at / (stopLimit - 1),
    color: colorAt(ramp, at / (stopLimit - 1)),
  }))

const gradientNames = new Set(["linearGradient", "radialGradient"])

const isStop = (child: Element | string): child is Element => typeof child !== "string" && child.name === "stop"

function chainOf(server: Element, ids: ReadonlyMap<string, Element>): readonly Element[] {
  const chain = [server]
  for (;;) {
    const link = (chain.at(-1)!.attrs.href ?? chain.at(-1)!.attrs["xlink:href"])?.trim()
    const next = link?.startsWith("#") ? ids.get(link.slice(1)) : undefined
    if (next === undefined || !gradientNames.has(next.name) || chain.includes(next)) return chain
    chain.push(next)
  }
}

function offsetOf(raw: string | undefined): number {
  const value = raw === undefined ? 0 : share(raw.trim())
  return Number.isFinite(value) ? clamp(value) : 0
}

function stopsOf(chain: readonly Element[], scope: PaintScope, label: string) {
  const owner = chain.find((element) => element.children.some(isStop))
  if (owner === undefined) return []
  const around = styleOf(owner, {}, scope.sheet(owner))
  let last = 0
  return owner.children.filter(isStop).map((stop) => {
    const style = styleOf(stop, around, scope.sheet(stop))
    last = Math.max(last, offsetOf(stop.attrs.offset))
    const raw = style["stop-color"] ?? "black"
    const tone = toneOf(raw, style)
    if (tone === undefined)
      scope.skip(`stop-color ${quote(raw)} in ${label} is not a color this import reads, so it is black.`)
    const read = typeof tone === "object" ? tone : { color: black, alpha: tone === "none" ? 0 : 1 }
    return { t: last, color: read.color, alpha: read.alpha * fraction(style["stop-opacity"]) }
  })
}

function oneOpacity(
  stops: readonly (Ramp & { readonly alpha: number })[],
  label: string,
  skip: (note: string) => void,
) {
  const most = stops.reduce((best, stop) => (stop.alpha > best.alpha ? stop : best))
  const even = stops.every((stop) => Math.abs(stop.alpha - most.alpha) < 0.005)
  if (!even && most.alpha > 0)
    skip(
      `${label} fades its stops' opacity, which a Doom gradient cannot, so it draws at ${String(Math.round(most.alpha * 100) / 100)} opacity.`,
    )
  return {
    alpha: most.alpha,
    ramp: stops.map((stop) => ({
      t: stop.t,
      color: even || most.alpha === 0 ? stop.color : mixed(most.color, stop.color, stop.alpha / most.alpha),
    })),
  }
}

const unturned = (point: Point, degrees: number): Point => {
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
  return { x: point.x * cos + point.y * sin, y: -point.x * sin + point.y * cos }
}

function inverse(m: Matrix): Matrix | undefined {
  const det = m[0] * m[3] - m[1] * m[2]
  if (!(Math.abs(det) > 1e-12)) return undefined
  return [
    m[3] / det,
    -m[1] / det,
    -m[2] / det,
    m[0] / det,
    (m[2] * m[5] - m[3] * m[4]) / det,
    (m[1] * m[4] - m[0] * m[5]) / det,
  ]
}

const flat = (shape: Shaped["shape"], color: doom.Color): Shaped => ({ shape, angle: 0, ramp: [{ t: 0.5, color }] })

function linear(space: Matrix, from: Point, to: Point, ramp: readonly Ramp[], role: Role, placed: Placed): Shaped {
  const vector = { x: to.x - from.x, y: to.y - from.y }
  const squared = vector.x * vector.x + vector.y * vector.y
  const back = inverse(space)
  if (squared === 0 || back === undefined) return flat("linear", ramp.at(-1)!.color)
  const { box, rotation } = placed
  const middle = applied(back, { x: box.x + box.w / 2, y: box.y + box.h / 2 })
  const atMiddle = ((middle.x - from.x) * vector.x + (middle.y - from.y) * vector.y) / squared
  const normal = unturned(
    {
      x: (back[0] * vector.x + back[1] * vector.y) / squared,
      y: (back[2] * vector.x + back[3] * vector.y) / squared,
    },
    rotation,
  )
  const along = role === "fill" ? normal : { x: box.w * normal.x, y: box.h * normal.y }
  const span = role === "fill" ? Math.abs(box.w * normal.x) + Math.abs(box.h * normal.y) : Math.hypot(along.x, along.y)
  if (!(span > 1e-9)) return flat("linear", colorAt(ramp, atMiddle))
  return {
    shape: "linear",
    angle: Math.round((Math.atan2(along.y, along.x) * 18_000) / Math.PI) / 100 + 0,
    ramp: ramp.map((stop) => ({ t: 0.5 + (stop.t - atMiddle) / span, color: stop.color })),
  }
}

type Circle = { readonly center: Point; readonly focus: Point; readonly r: number; readonly inner: number }

function radial(
  space: Matrix,
  circle: Circle,
  ramp: readonly Ramp[],
  placed: Placed,
  label: string,
  skip: (note: string) => void,
): Shaped {
  const { box, rotation } = placed
  const [rx, ry] = [box.w / 2, box.h / 2]
  if (!(circle.r > 0) || !(rx > 0 && ry > 0)) return flat("radial", ramp.at(-1)!.color)
  const center = applied(space, circle.center)
  const off = unturned({ x: center.x - box.x - rx, y: center.y - box.y - ry }, rotation)
  const focus = applied(space, circle.focus)
  const drift = unturned({ x: focus.x - center.x, y: focus.y - center.y }, rotation)
  const a = unturned({ x: space[0] * circle.r, y: space[1] * circle.r }, rotation)
  const b = unturned({ x: space[2] * circle.r, y: space[3] * circle.r }, rotation)
  const [xx, yy, xy] = [a.x * a.x + b.x * b.x, a.y * a.y + b.y * b.y, a.x * a.y + b.x * b.y]
  const [kx, ky] = [Math.sqrt(xx) / rx, Math.sqrt(yy) / ry]
  const k = Math.sqrt(kx * ky)
  const slack = 0.02
  const hole = clamp(circle.inner / circle.r)
  const placedRamp = ramp.map((stop) => ({ t: k * (hole + stop.t * (1 - hole)), color: stop.color }))
  const issue =
    Math.hypot(off.x / rx, off.y / ry) > slack || Math.hypot(drift.x / rx, drift.y / ry) > slack * k
      ? "is centered off the middle of the box, so it draws centered"
      : Math.abs(kx - ky) > slack * k || Math.abs(xy) > slack * Math.sqrt(xx * yy)
        ? "is not an ellipse that fits the box, so it draws stretched to the box"
        : placedRamp.at(-1)!.t > 1 + 1e-6 && !doom.sameColor(colorAt(placedRamp, 1), placedRamp.at(-1)!.color)
          ? "reaches past the ellipse inside the box, so the corners keep its edge color"
          : undefined
  if (issue !== undefined) skip(`${label} ${issue}.`)
  return { shape: "radial", angle: 0, ramp: placedRamp }
}

function gradientPaint(
  server: Element,
  opacity: number,
  role: Role,
  scope: PaintScope,
): readonly doom.Paint[] | string {
  const chain = chainOf(server, scope.ids)
  const attr = (name: string) => chain.find((element) => element.attrs[name] !== undefined)?.attrs[name]
  const label = quote(`#${server.attrs.id ?? ""}`)
  const stops = stopsOf(chain, scope, label)
  if (stops.length === 0) return []
  const uneven = stops.some((stop) => Math.abs(stop.alpha - stops[0]!.alpha) >= 0.005)
  const behind = uneven ? scope.backdrop : undefined
  const { ramp, alpha } =
    behind === undefined
      ? oneOpacity(stops, label, scope.skip)
      : { ramp: stops.map((stop) => ({ t: stop.t, color: mixed(behind, stop.color, stop.alpha * opacity) })), alpha: 1 }
  const strength = behind === undefined ? opacity * alpha : 1
  if (!(strength > 0)) return []
  const { bounds, viewport, placed } = scope
  const byBox = attr("gradientUnits")?.trim() !== "userSpaceOnUse"
  if (byBox && !(bounds.w > 0 && bounds.h > 0))
    return `${label} has gradientUnits objectBoundingBox on a shape with no width or height`
  if (role === "stroke" && !(placed.box.w > 1e-6 && placed.box.h > 1e-6)) {
    if (ramp.some((stop) => !doom.sameColor(stop.color, ramp[0]!.color)))
      scope.skip(
        `A Doom gradient stroke cannot paint a straight horizontal or vertical line, so ${label} draws as one color.`,
      )
    return [solid(colorAt(ramp, 0.5), strength)]
  }
  const own = transformOf(attr("gradientTransform"))
  if (own === undefined) scope.skip(`gradientTransform on ${label} is not one this import reads, so it is left out.`)
  const unit: Matrix = byBox ? [bounds.w, 0, 0, bounds.h, bounds.x, bounds.y] : identity
  const space = multiply(multiply(scope.matrix, unit), own ?? identity)
  const diagonal = Math.hypot(viewport.w, viewport.h) / Math.SQRT2
  const at = (name: string, fallback: string, whole: number) =>
    lengthOf(attr(name) ?? fallback, byBox ? 1 : whole) ?? lengthOf(fallback, byBox ? 1 : whole)!
  const spread = attr("spreadMethod")?.trim()
  if (spread === "reflect" || spread === "repeat") scope.skip(`spreadMethod ${spread} on ${label} draws as pad.`)
  const center = { x: at("cx", "50%", viewport.w), y: at("cy", "50%", viewport.h) }
  const shaped =
    server.name === "linearGradient"
      ? linear(
          space,
          { x: at("x1", "0%", viewport.w), y: at("y1", "0%", viewport.h) },
          { x: at("x2", "100%", viewport.w), y: at("y2", "0%", viewport.h) },
          ramp,
          role,
          placed,
        )
      : radial(
          space,
          {
            center,
            focus: {
              x: attr("fx") === undefined ? center.x : at("fx", "50%", viewport.w),
              y: attr("fy") === undefined ? center.y : at("fy", "50%", viewport.h),
            },
            r: at("r", "50%", diagonal),
            inner: at("fr", "0%", diagonal),
          },
          ramp,
          placed,
          label,
          scope.skip,
        )
  const all = padded(shaped.ramp)
  if (all.length > stopLimit)
    scope.skip(`${label} has more than ${String(stopLimit)} stops, so it is resampled to ${String(stopLimit)}.`)
  const stopsKept = all.length > stopLimit ? resampled(all) : all
  const first = stopsKept[0]!
  if (stopsKept.every((stop) => doom.sameColor(stop.color, first.color))) return [solid(first.color, strength)]
  return [
    {
      kind: "gradient",
      shape: shaped.shape,
      angle: shaped.angle,
      stops: stopsKept.map((stop) => ({ at: Math.round(stop.t * 10_000) / 10_000, color: stop.color })),
      ...opaque(strength),
    },
  ]
}

function painted(raw: string, opacity: number, style: Style, role: Role, scope: PaintScope): readonly doom.Paint[] {
  const link = /^url\(\s*['"]?#([^'"\s)]+)['"]?\s*\)(.*)$/.exec(raw.trim())
  if (link !== null) {
    const fallback = link[2]!.trim()
    const server = scope.ids.get(link[1]!)
    const drawn =
      server !== undefined && gradientNames.has(server.name)
        ? gradientPaint(server, opacity, role, scope)
        : `${quote(raw.trim())} is not a gradient this import reads`
    if (typeof drawn !== "string") return drawn
    scope.skip(`${drawn}, so it paints ${fallback === "" ? "nothing" : quote(fallback)}.`)
    return fallback === "" ? [] : painted(fallback, opacity, style, role, scope)
  }
  const tone = toneOf(raw, style)
  if (tone === undefined) {
    scope.skip(`${quote(raw)} is not a color this import reads, so it paints nothing.`)
    return []
  }
  if (tone === "none" || tone.alpha === 0) return []
  return [solid(tone.color, tone.alpha * opacity)]
}

export function paintsOf(style: Style, role: Role, scope: PaintScope): readonly doom.Paint[] {
  const raw = style[role]
  return raw === undefined ? [] : painted(raw, fraction(style[`${role}-opacity`]), style, role, scope)
}

export function strokeStyleOf(style: Style, weight: number, skip: (note: string) => void): doom.StrokeStyle {
  const raw = style["stroke-dasharray"]
  const listed = raw === undefined || raw.trim() === "none" ? [] : numbersIn(raw)
  const dashes = listed.length % 2 === 1 ? [...listed, ...listed] : listed
  if (dashes.length === 0 || dashes.some((n) => n < 0) || dashes.every((n) => n === 0))
    return { weight, align: "center", dash: "solid" }
  const unit = lengthOf(style["stroke-width"]) || 1
  const [on, off] = [dashes[0]! / unit, dashes[1]! / unit]
  const dash = on <= 1.5 ? "dot" : "dash"
  const near = (value: number, target: number) => value >= target / 2 && value <= target * 2
  const plain = dashes.every((n, at) => n === dashes[at % 2])
  if (!plain || !near(off, 2) || (dash === "dash" && !near(on, 3)))
    skip(
      `stroke-dasharray ${quote(raw!)} draws as Doom's ${dash === "dash" ? "dash, 3 on and 2 off" : "dots, 2 apart"}, in stroke widths.`,
    )
  return { weight, align: "center", dash }
}

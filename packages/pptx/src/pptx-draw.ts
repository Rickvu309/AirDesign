import * as doom from "@airdesign/doom"

export type Emu = (px: number) => number
export type Frame = {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly rotation?: number
  readonly flipH?: boolean
  readonly flipV?: boolean
}

const unit = 100_000
const turnUnit = 60_000
const fullTurn = 360 * turnUnit

const xmlChar = (char: string): boolean => {
  const code = char.codePointAt(0) ?? 0
  return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 0xfffe && code !== 0xffff)
}

export const esc = (text: string): string =>
  [...text]
    .filter(xmlChar)
    .join("")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")

export const fraction = (value: number): number => Math.round(Math.max(0, Math.min(1, value)) * unit)

export const turn = (degrees: number): number => ((Math.round(degrees * turnUnit) % fullTurn) + fullTurn) % fullTurn

export function colorXml(hex: string, alpha: number): string {
  const value = hex.replace("#", "").toUpperCase()
  return alpha >= 1
    ? `<a:srgbClr val="${value}"/>`
    : `<a:srgbClr val="${value}"><a:alpha val="${fraction(alpha)}"/></a:srgbClr>`
}

type Stop = doom.GradientStop<doom.Hex>

const solidXml = (hex: string, alpha: number): string => `<a:solidFill>${colorXml(hex, alpha)}</a:solidFill>`

function withinBox(stops: readonly Stop[]): readonly Stop[] {
  const past = stops.findIndex(({ at }) => at > 1)
  if (past === -1) return stops.flatMap((stop, at) => (at === stops.length - 1 ? [stop, { ...stop, at: 1 }] : [stop]))
  const [from, to] = [stops[Math.max(0, past - 1)]!, stops[past]!]
  const share = to.at > from.at ? (1 - from.at) / (to.at - from.at) : 0
  const inside = past === 0 ? [{ ...to, at: 0 }] : stops.slice(0, past)
  return [...inside, { ...doom.mixedStop(from, to, share), at: 1 }]
}

function gradientXml(paint: Extract<doom.ResolvedPaint, { kind: "gradient" }>, alpha: number): string {
  const radial = paint.shape === "radial"
  const { center = doom.gradientMiddle, radius = doom.gradientMiddle } = paint
  const far = Math.hypot(Math.max(center.x, 1 - center.x), Math.max(center.y, 1 - center.y))
  const reach = radial ? Math.sqrt(radius.x * radius.y) / far : 1
  const placed = doom.straightStops(paint.stops).map((stop) => ({ ...stop, at: stop.at * reach }))
  const list = (radial ? withinBox(placed) : placed)
    .map(
      ({ at, color, opacity = 1 }) =>
        `<a:gs pos="${fraction(at)}">${colorXml(color, alpha * paint.opacity * opacity)}</a:gs>`,
    )
    .join("")
  const [left, top, right, bottom] = [center.x, center.y, 1 - center.x, 1 - center.y].map((share) =>
    Math.round(share * unit),
  )
  const direction = radial
    ? `<a:path path="circle"><a:fillToRect l="${left}" t="${top}" r="${right}" b="${bottom}"/></a:path>`
    : `<a:lin ang="${turn(paint.angle)}" scaled="0"/>`
  return `<a:gradFill rotWithShape="1"><a:gsLst>${list}</a:gsLst>${direction}</a:gradFill>`
}

export function paintXml(paint: doom.ResolvedPaint | undefined, alpha: number, picture: () => string): string {
  if (paint === undefined) return "<a:noFill/>"
  if (paint.kind === "solid") return solidXml(paint.color, alpha * paint.opacity)
  if (paint.kind === "gradient") return gradientXml(paint, alpha)
  return picture()
}

const dashes = { solid: "solid", dash: "dash", dot: "sysDot" } as const

type Ends = { readonly head?: string; readonly tail?: string }

export function strokeXml(
  paint: doom.ResolvedPaint | undefined,
  stroke: doom.StrokeStyle | null,
  alpha: number,
  emu: Emu,
  ends: Ends = {},
  rounded = false,
): string {
  if (paint === undefined || stroke === null || stroke.weight <= 0 || paint.kind === "image")
    return "<a:ln><a:noFill/></a:ln>"
  const cap = rounded || stroke.dash === "dot" ? ` cap="rnd"` : ""
  const dash = stroke.dash === "solid" ? "" : `<a:prstDash val="${dashes[stroke.dash]}"/>`
  const join = rounded || stroke.dash === "dot" ? "<a:round/>" : '<a:miter lim="800000"/>'
  const head = ends.head === undefined ? "" : `<a:headEnd type="${ends.head}" w="med" len="med"/>`
  const tail = ends.tail === undefined ? "" : `<a:tailEnd type="${ends.tail}" w="med" len="med"/>`
  return `<a:ln w="${Math.max(1, emu(stroke.weight))}"${cap}>${paintXml(paint, alpha, () => "<a:noFill/>")}${dash}${join}${head}${tail}</a:ln>`
}

export function effectsXml(
  effects: readonly doom.ResolvedEffect[],
  alpha: number,
  emu: Emu,
  w: number,
  h: number,
): string {
  const inner = effects.find((effect) => effect.kind === "innerShadow")
  const outer = effects.find((effect) => effect.kind === "dropShadow")
  const shadow = (effect: typeof inner) => {
    if (effect === undefined || (effect.kind !== "innerShadow" && effect.kind !== "dropShadow")) return ""
    const distance = emu(Math.hypot(effect.x, effect.y))
    const direction = turn((Math.atan2(effect.y, effect.x) * 180) / Math.PI)
    const color = colorXml(effect.color, alpha * effect.opacity)
    const where = `blurRad="${emu(effect.blur)}" dist="${distance}" dir="${direction}"`
    if (effect.kind === "innerShadow") return `<a:innerShdw ${where}>${color}</a:innerShdw>`
    const sx = w > 0 ? Math.round(((w + 2 * effect.spread) / w) * unit) : unit
    const sy = h > 0 ? Math.round(((h + 2 * effect.spread) / h) * unit) : unit
    return `<a:outerShdw ${where} sx="${sx}" sy="${sy}" algn="ctr" rotWithShape="0">${color}</a:outerShdw>`
  }
  const list = shadow(inner) + shadow(outer)
  return list === "" ? "" : `<a:effectLst>${list}</a:effectLst>`
}

export function xfrmXml(frame: Frame, emu: Emu, tag = "a:xfrm", child?: Frame): string {
  const rot = frame.rotation === undefined || frame.rotation === 0 ? "" : ` rot="${turn(frame.rotation)}"`
  const flips = `${frame.flipH === true ? ` flipH="1"` : ""}${frame.flipV === true ? ` flipV="1"` : ""}`
  const ext = `<a:off x="${emu(frame.x)}" y="${emu(frame.y)}"/><a:ext cx="${Math.max(1, emu(frame.w))}" cy="${Math.max(1, emu(frame.h))}"/>`
  const inner =
    child === undefined
      ? ""
      : `<a:chOff x="${emu(child.x)}" y="${emu(child.y)}"/><a:chExt cx="${Math.max(1, emu(child.w))}" cy="${Math.max(1, emu(child.h))}"/>`
  return `<${tag}${rot}${flips}>${ext}${inner}</${tag}>`
}

export type Outline = { readonly d: string; readonly fill: boolean; readonly stroke: boolean }

export function customXml(
  outlines: readonly Outline[],
  w: number,
  h: number,
  emu: Emu,
  shift: doom.Point = { x: 0, y: 0 },
): string {
  const cx = Math.max(1, emu(w))
  const cy = Math.max(1, emu(h))
  const pt = (spot: doom.Point) => `<a:pt x="${emu(spot.x - shift.x)}" y="${emu(spot.y - shift.y)}"/>`
  const paths = outlines
    .map(({ d, fill, stroke }) => {
      const body = doom
        .pathSegments(d)
        .map((segment) =>
          segment.kind === "move"
            ? `<a:moveTo>${pt(segment.to)}</a:moveTo>`
            : segment.kind === "line"
              ? `<a:lnTo>${pt(segment.to)}</a:lnTo>`
              : segment.kind === "cubic"
                ? `<a:cubicBezTo>${pt(segment.c1)}${pt(segment.c2)}${pt(segment.to)}</a:cubicBezTo>`
                : "<a:close/>",
        )
        .join("")
      return `<a:path w="${cx}" h="${cy}"${fill ? "" : ` fill="none"`}${stroke ? "" : ` stroke="0"`}>${body}</a:path>`
    })
    .join("")
  return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst>${paths}</a:pathLst></a:custGeom>`
}

export const presetXml = (name: string, guides: readonly (readonly [string, number])[] = []): string =>
  `<a:prstGeom prst="${name}"><a:avLst>${guides.map(([guide, value]) => `<a:gd name="${guide}" fmla="val ${Math.round(value)}"/>`).join("")}</a:avLst></a:prstGeom>`

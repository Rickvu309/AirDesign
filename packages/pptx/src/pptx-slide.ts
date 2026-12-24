import * as doom from "@airdesign/doom"
import {
  customXml,
  effectsXml,
  esc,
  fraction,
  paintXml,
  presetXml,
  strokeXml,
  xfrmXml,
  type Frame,
  type Outline,
} from "./pptx-draw.js"
import type { MorphName } from "./morph-names.js"
import { kindXml } from "./pptx-kinds.js"
import { textBodyXml, type TextKit } from "./pptx-text.js"

export type Picture = {
  readonly bytes: Uint8Array
  readonly type: "png" | "jpeg" | "gif"
  readonly w: number
  readonly h: number
  readonly svg?: Uint8Array
}

export type Embedded = { readonly embed: string; readonly svg?: string; readonly picture: Picture }

export type SlideKit = TextKit & {
  readonly view: doom.Doom
  readonly lang: string | undefined
  readonly tileScale: number
  readonly plate: string | undefined
  readonly picture: (key: string) => Embedded | undefined
  readonly nextId: () => number
  readonly morphName: MorphName
  readonly part: string
}

type Resolved = doom.Resolved
type Image = Extract<doom.ResolvedPaint, { kind: "image" }>

const svgUri = "{96DAC541-7B7A-43D3-8B79-37D633B846F1}"
const svgNs = "http://schemas.microsoft.com/office/drawing/2016/SVG/main"
const arrowEnds: Partial<Record<doom.Arrowhead, string>> = { arrow: "arrow", triangle: "triangle", circle: "oval" }
const roundTextInset = 0.29289

export const assetKey = (asset: string): string => `asset:${asset}`
export const iconKey = (node: string): string => `icon:${node}`
const partOf = (kit: SlideKit, part: string): SlideKit => ({ ...kit, part: `${kit.part} ${part}` })

function nameOf(kit: SlideKit, id: string, fallback: string): string {
  const node = kit.view.nodes.get(id as doom.NodeId)
  return kit.morphName(id, kit.part) ?? doom.propOf(node, "name") ?? fallback
}

function linkOf(kit: SlideKit, id: string): string {
  const target = doom.propOf(kit.view.nodes.get(id as doom.NodeId), "link")
  return target === undefined ? "" : kit.link(target)
}

function cNvPr(kit: SlideKit, id: string, fallback: string): string {
  const link = linkOf(kit, id)
  const open = `<p:cNvPr id="${kit.nextId()}" name="${esc(nameOf(kit, id, fallback))}"`
  return link === "" ? `${open}/>` : `${open}>${link}</p:cNvPr>`
}

export function blipXml(
  paint: Image,
  embedded: Embedded,
  box: { readonly w: number; readonly h: number },
  alpha: number,
  kit: Pick<SlideKit, "tileScale">,
  tag: "a:blipFill" | "p:blipFill",
): string {
  const { w: iw, h: ih } = embedded.picture
  const opacity = alpha * paint.opacity
  const filters = paint.filters
  const effects = [
    opacity < 1 ? `<a:alphaModFix amt="${fraction(opacity)}"/>` : "",
    paint.recolor === undefined
      ? ""
      : `<a:clrRepl><a:srgbClr val="${paint.recolor.slice(1).toUpperCase()}"/></a:clrRepl>`,
    filters?.saturation !== undefined && filters.saturation <= -1 ? "<a:grayscl/>" : "",
    filters?.exposure === undefined && filters?.contrast === undefined
      ? ""
      : `<a:lum bright="${Math.round((filters.exposure ?? 0) * 100_000)}" contrast="${Math.round((filters.contrast ?? 0) * 100_000)}"/>`,
  ].join("")
  const svg =
    embedded.svg === undefined
      ? ""
      : `<a:extLst><a:ext uri="${svgUri}"><asvg:svgBlip xmlns:asvg="${svgNs}" r:embed="${embedded.svg}"/></a:ext></a:extLst>`
  const blip = `<a:blip r:embed="${embedded.embed}">${effects}${svg}</a:blip>`
  const rect = (l: number, t: number, r: number, b: number) =>
    `l="${Math.round(l * 100_000)}" t="${Math.round(t * 100_000)}" r="${Math.round(r * 100_000)}" b="${Math.round(b * 100_000)}"`
  if (paint.fit === "tile") {
    const scale = Math.round(kit.tileScale * 100_000)
    return `<${tag} rotWithShape="1">${blip}<a:tile tx="0" ty="0" sx="${scale}" sy="${scale}" flip="none" algn="ctr"/></${tag}>`
  }
  if (paint.fit === "fit" && iw > 0 && ih > 0 && box.w > 0 && box.h > 0) {
    const scale = Math.min(box.w / iw, box.h / ih)
    const x = (box.w - iw * scale) / 2 / box.w
    const y = (box.h - ih * scale) / 2 / box.h
    return `<${tag} rotWithShape="1">${blip}<a:stretch><a:fillRect ${rect(x, y, x, y)}/></a:stretch></${tag}>`
  }
  const crop = paint.fit === "crop" ? paint.crop : undefined
  if (crop !== undefined)
    return `<${tag} rotWithShape="1">${blip}<a:srcRect ${rect(crop.x, crop.y, 1 - crop.x - crop.w, 1 - crop.y - crop.h)}/><a:stretch><a:fillRect/></a:stretch></${tag}>`
  if (iw <= 0 || ih <= 0 || box.w <= 0 || box.h <= 0)
    return `<${tag} rotWithShape="1">${blip}<a:stretch><a:fillRect/></a:stretch></${tag}>`
  const scale = Math.max(box.w / iw, box.h / ih)
  const x = (1 - box.w / scale / iw) / 2
  const y = (1 - box.h / scale / ih) / 2
  return `<${tag} rotWithShape="1">${blip}<a:srcRect ${rect(x, y, x, y)}/><a:stretch><a:fillRect/></a:stretch></${tag}>`
}

function fillOf(paint: doom.ResolvedPaint | undefined, box: Frame, alpha: number, kit: SlideKit): string {
  return paintXml(paint, alpha, () => {
    if (paint?.kind !== "image") return "<a:noFill/>"
    const embedded = kit.picture(assetKey(paint.asset))
    return embedded === undefined ? "<a:noFill/>" : blipXml(paint, embedded, box, alpha, kit, "a:blipFill")
  })
}

type Body = { readonly geometry: string; readonly frame: Frame; readonly textShift: number }

function bodyOf(node: Resolved, kit: SlideKit): Body {
  const { box, geometry, stroke } = node
  const boxy =
    geometry === null || geometry.kind === "rect" || geometry.kind === "ellipse" || geometry.kind === "preset"
  const aligned = boxy && stroke !== null && node.strokes.length > 0 && stroke.sides === undefined
  const shift = !aligned
    ? 0
    : stroke.align === "inside"
      ? stroke.weight / 2
      : stroke.align === "outside"
        ? -stroke.weight / 2
        : 0
  const frame: Frame = {
    ...box,
    x: box.x + shift,
    y: box.y + shift,
    w: Math.max(0, box.w - 2 * shift),
    h: Math.max(0, box.h - 2 * shift),
  }
  if (geometry?.kind === "ellipse") return { geometry: presetXml("ellipse"), frame, textShift: shift }
  if (geometry?.kind === "preset") {
    const names = Object.keys(doom.adjustOf(geometry.name))
    const guides = geometry.adjust.flatMap((value, at) =>
      names[at] === undefined ? [] : [[names[at], value] as const],
    )
    return { geometry: presetXml(geometry.name, guides), frame, textShift: shift }
  }
  if (geometry?.kind === "path")
    return {
      geometry: customXml([{ d: geometry.d, fill: true, stroke: true }], box.w, box.h, kit.emu),
      frame,
      textShift: 0,
    }
  const inset = (corner: number) => Math.max(0, corner - shift)
  const [topLeft, topRight, bottomRight, bottomLeft] = node.radius
  const radius = [inset(topLeft), inset(topRight), inset(bottomRight), inset(bottomLeft)] as const
  const [first = 0] = radius
  if (radius.every((corner) => corner === 0)) return { geometry: presetXml("rect"), frame, textShift: shift }
  if (radius.every((corner) => corner === first)) {
    const side = Math.min(frame.w, frame.h)
    const adjust = side <= 0 ? 0 : Math.min(50_000, (first / side) * 100_000)
    return { geometry: presetXml("roundRect", [["adj", adjust]]), frame, textShift: shift + first * roundTextInset }
  }
  const outline = doom.roundedRectPath(frame.w, frame.h, radius)
  return {
    geometry: customXml([{ d: outline, fill: true, stroke: true }], frame.w, frame.h, kit.emu),
    frame,
    textShift: shift,
  }
}

function textOf(node: Resolved, kit: SlideKit, shift: number, alpha: number): string {
  if (node.text === null || node.text.lines.length === 0) return ""
  const source = doom.propOf(kit.view.nodes.get(node.id as doom.NodeId), "text")
  const padding = source?.padding ?? { t: 0, r: 0, b: 0, l: 0 }
  const insets = { t: padding.t - shift, l: padding.l - shift, r: padding.r - shift, b: padding.b - shift }
  const preset = node.geometry?.kind === "ellipse" || node.geometry?.kind === "preset"
  const area = preset ? doom.textArea(node.geometry, node.box.w, node.box.h).x : 0
  const lines = node.text.lines.map((line) => ({ ...line, x: line.x - shift - area }))
  return textBodyXml(
    {
      lines,
      source,
      insets,
      anchor: source?.alignV ?? "top",
      wrap: source?.wrap !== "none" && source?.resize !== "widthAndHeight",
      alpha,
      lang: lines[0]?.locale ?? kit.lang,
    },
    kit,
  )
}

function plainShape(kit: SlideKit, id: string, frame: Frame, geometry: string, inner: string, text = "", box = false) {
  return (
    `<p:sp><p:nvSpPr>${cNvPr(kit, id, "Shape")}<p:cNvSpPr${box ? ` txBox="1"` : ""}/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr>${xfrmXml(frame, kit.emu)}${geometry}${inner}</p:spPr>${text}</p:sp>`
  )
}

function pictureXml(
  node: Resolved,
  paint: Image,
  embedded: Embedded,
  body: Body,
  alpha: number,
  kit: SlideKit,
): string {
  const line = strokeXml(node.strokes[0], node.stroke, alpha, kit.emu, {}, node.geometry?.kind === "path")
  const effects = effectsXml(node.effects, alpha, kit.emu, node.box.w, node.box.h)
  return (
    `<p:pic><p:nvPicPr>${cNvPr(kit, node.id, "Picture")}<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
    `${blipXml(paint, embedded, body.frame, alpha, kit, "p:blipFill")}` +
    `<p:spPr>${xfrmXml(body.frame, kit.emu)}${body.geometry}${line}${effects}</p:spPr></p:pic>`
  )
}

function sidesXml(node: Resolved, alpha: number, kit: SlideKit): string {
  const paint = node.strokes[0]
  const sides = node.stroke?.sides
  if (paint?.kind !== "solid" || sides === undefined) return ""
  const { w, h, flipH, flipV } = node.box
  const [top, bottom] = flipV ? [sides.b, sides.t] : [sides.t, sides.b]
  const [left, right] = flipH ? [sides.r, sides.l] : [sides.l, sides.r]
  const bars: (Frame & { readonly side: string })[] = [
    ...(top ? [{ side: "top", x: 0, y: 0, w, h: top }] : []),
    ...(bottom ? [{ side: "bottom", x: 0, y: h - bottom, w, h: bottom }] : []),
    ...(left ? [{ side: "left", x: 0, y: 0, w: left, h }] : []),
    ...(right ? [{ side: "right", x: w - right, y: 0, w: right, h }] : []),
  ]
  const fill = paintXml(paint, alpha, () => "<a:noFill/>")
  return bars
    .map((bar) => plainShape(partOf(kit, bar.side), node.id, bar, presetXml("rect"), `${fill}<a:ln><a:noFill/></a:ln>`))
    .join("")
}

function shapeXml(node: Resolved, alpha: number, kit: SlideKit): string {
  if (node.stroke?.sides !== undefined && node.strokes[0]?.kind === "solid") {
    const local = { ...node, box: { ...node.box, x: 0, y: 0, rotation: 0 } }
    const inner =
      shapeXml({ ...local, stroke: null, strokes: [] }, alpha, partOf(kit, "body")) + sidesXml(local, alpha, kit)
    return groupXml(
      kit,
      node.id,
      { ...node.box, flipH: false, flipV: false },
      { x: 0, y: 0, w: node.box.w, h: node.box.h },
      inner,
    )
  }
  const body = bodyOf(node, kit)
  const fills = node.fills
  const only = fills.length === 1 ? fills[0] : undefined
  const text = textOf(node, kit, body.textShift, alpha)
  const embedded = only?.kind === "image" ? kit.picture(assetKey(only.asset)) : undefined
  if (only?.kind === "image" && embedded !== undefined && text === "")
    return pictureXml(node, only, embedded, body, alpha, kit)
  const effects = effectsXml(node.effects, alpha, kit.emu, node.box.w, node.box.h)
  const bare = bodyOf({ ...node, strokes: [] }, kit).geometry
  const under = fills
    .slice(0, -1)
    .map((paint, at) =>
      plainShape(
        partOf(kit, `fill ${at + 1}`),
        node.id,
        node.box,
        bare,
        `${fillOf(paint, node.box, alpha, kit)}<a:ln><a:noFill/></a:ln>${at === 0 ? effects : ""}`,
      ),
    )
    .join("")
  const line = strokeXml(node.strokes[0], node.stroke, alpha, kit.emu, {}, node.geometry?.kind === "path")
  const top = plainShape(
    kit,
    node.id,
    body.frame,
    body.geometry,
    `${fillOf(fills.at(-1), body.frame, alpha, kit)}${line}${fills.length > 1 ? "" : effects}`,
    node.box.flipV ? "" : text,
    fills.length === 0 && node.strokes.length === 0 && text !== "",
  )
  if (!node.box.flipV || text === "") return under + top
  const upright = { ...body.frame, flipV: false }
  return (
    under +
    top +
    plainShape(partOf(kit, "text"), node.id, upright, body.geometry, "<a:noFill/><a:ln><a:noFill/></a:ln>", text, true)
  )
}

function groupXml(kit: SlideKit, id: string, frame: Frame, child: Frame, inner: string): string {
  return (
    `<p:grpSp><p:nvGrpSpPr>${cNvPr(kit, id, "Group")}<p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
    `<p:grpSpPr>${xfrmXml(frame, kit.emu, "a:xfrm", child)}</p:grpSpPr>${inner}</p:grpSp>`
  )
}

export function iconXml(node: Resolved, alpha: number, kit: SlideKit): string {
  const embedded = kit.picture(iconKey(node.id))
  if (embedded === undefined) return ""
  const paint: Image = { kind: "image", asset: node.id, fit: "fill", opacity: 1 }
  const blip = blipXml(paint, embedded, embedded.picture, alpha, kit, "p:blipFill")
  return (
    `<p:pic><p:nvPicPr>${cNvPr(kit, node.id, "Icon")}<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
    `${blip}<p:spPr>${xfrmXml(node.box, kit.emu)}${presetXml("rect")}</p:spPr></p:pic>`
  )
}

const dOf = (points: readonly doom.Point[]) => {
  const [first, ...rest] = points
  if (first === undefined) return ""
  const spot = (point: doom.Point) => `${point.x} ${point.y}`
  return `M${spot(first)}${rest.map((point) => `L${spot(point)}`).join("")}`
}

function boundsOf(points: readonly doom.Point[]): Frame {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

function headOutlines(kind: doom.Arrowhead, weight: number, at: doom.Point, from: doom.Point): Outline[] {
  const head = doom.arrowhead(kind, weight)
  if (head.kind !== "cardinality") return []
  const angle = Math.atan2(at.y - from.y, at.x - from.x)
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const place = (point: doom.Point): doom.Point => {
    const x = point.x - head.ref.x
    const y = point.y - head.ref.y
    return { x: at.x + cos * x - sin * y, y: at.y + sin * x + cos * y }
  }
  const lines = head.paths.map((path) => ({ d: dOf(path.map(place)), fill: false, stroke: true }))
  if (head.ring === undefined) return lines
  const center = place(head.ring.center)
  const r = head.ring.radius
  const ring = `M${center.x - r} ${center.y}A${r} ${r} 0 1 0 ${center.x + r} ${center.y}A${r} ${r} 0 1 0 ${center.x - r} ${center.y}Z`
  return [...lines, { d: ring, fill: false, stroke: true }]
}

function lineXml(node: Resolved, alpha: number, kit: SlideKit): string {
  const geometry = node.geometry
  if (geometry?.kind !== "line") return ""
  const matrix = doom.artMatrix(doom.identityMatrix, node.box)
  const points = geometry.points.map((point) => doom.applyMatrix(matrix, point))
  const curve = geometry.route === "curve" && points.length === 4
  const weight = node.stroke?.weight ?? 1
  const [startHead, endHead] = geometry.arrows
  const ends = {
    ...(arrowEnds[startHead as doom.Arrowhead] === undefined ? {} : { head: arrowEnds[startHead as doom.Arrowhead]! }),
    ...(arrowEnds[endHead as doom.Arrowhead] === undefined ? {} : { tail: arrowEnds[endHead as doom.Arrowhead]! }),
  }
  const heads: Outline[] = []
  const first = points[0]
  const last = points.at(-1)
  if (first !== undefined && points[1] !== undefined && doom.isCardinality(startHead))
    heads.push(...headOutlines(startHead, weight, first, points[1]))
  if (last !== undefined && points.at(-2) !== undefined && doom.isCardinality(endHead))
    heads.push(...headOutlines(endHead, weight, last, points.at(-2)!))
  const frame = boundsOf(points)
  const stroke = strokeXml(node.strokes[0], node.stroke, alpha, kit.emu, ends, true)
  const shaft = plainShape(
    kit,
    node.id,
    frame,
    customXml(
      [{ d: doom.segmentsPath(doom.routeSegments(points, curve, node.radius[0])), fill: false, stroke: true }],
      frame.w,
      frame.h,
      kit.emu,
      frame,
    ),
    `<a:noFill/>${stroke}`,
  )
  const headFrame = heads.length === 0 ? undefined : boundsOf(heads.flatMap((outline) => outlinePoints(outline.d)))
  const headStroke = node.stroke === null ? null : { ...node.stroke, dash: "solid" as const }
  const headShape =
    headFrame === undefined
      ? ""
      : plainShape(
          partOf(kit, "heads"),
          node.id,
          headFrame,
          customXml(heads, headFrame.w, headFrame.h, kit.emu, headFrame),
          `<a:noFill/>${strokeXml(node.strokes[0], headStroke, alpha, kit.emu, {}, true)}`,
        )
  return shaft + headShape + labelXml(node, alpha, kit)
}

function outlinePoints(d: string): doom.Point[] {
  return doom
    .pathSegments(d)
    .flatMap((segment) =>
      segment.kind === "close" ? [] : segment.kind === "cubic" ? [segment.c1, segment.c2, segment.to] : [segment.to],
    )
}

function labelXml(node: Resolved, alpha: number, kit: SlideKit): string {
  const geometry = node.geometry
  if (geometry?.kind !== "line" || geometry.label === undefined || node.text === null) return ""
  const plate = geometry.label
  const frame = { x: node.box.x + plate.x, y: node.box.y + plate.y, w: plate.w, h: plate.h }
  const source = doom.propOf(kit.view.nodes.get(node.id as doom.NodeId), "text")
  const lines = node.text.lines.map((line) => ({ ...line, x: 0 }))
  const text = textBodyXml(
    { lines, source, insets: { t: 0, r: 0, b: 0, l: 0 }, anchor: "center", wrap: false, alpha, lang: kit.lang },
    kit,
  )
  const fill =
    kit.plate === undefined
      ? "<a:noFill/>"
      : paintXml({ kind: "solid", color: kit.plate as doom.Hex, opacity: 1 }, 1, () => "")
  return plainShape(
    partOf(kit, "label"),
    node.id,
    frame,
    presetXml("rect"),
    `${fill}<a:ln><a:noFill/></a:ln>`,
    text.replace(/algn="[a-z]+"/g, `algn="ctr"`),
    true,
  )
}

export function nodeXml(node: Resolved, alpha: number, kit: SlideKit): string {
  if (node.mask) return ""
  const opacity = alpha * node.opacity
  if (node.geometry?.kind === "line") return lineXml(node, opacity, kit)
  const own = kindXml(node)
  if (own !== undefined) return own.xml(node, opacity, kit)
  if (node.type !== "frame" || node.children.length === 0) return shapeXml(node, opacity, kit)
  const { box } = node
  const painted = node.fills.length > 0 || node.strokes.length > 0 || node.effects.length > 0
  const origin = box.fit?.origin ?? { x: 0, y: 0 }
  const backing = painted
    ? shapeXml({ ...node, box: { ...box, x: origin.x, y: origin.y, rotation: 0 } }, opacity, partOf(kit, "back"))
    : ""
  const children = node.children.map((child) => nodeXml(child, opacity, kit)).join("")
  return groupXml(
    kit,
    node.id,
    { ...box, flipH: false, flipV: false },
    { x: origin.x, y: origin.y, w: box.w, h: box.h },
    backing + children,
  )
}

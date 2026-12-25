import * as doom from "@airdesign/doom"

import { type Art, bytesIn, layersIn, union, unlessHeavy } from "./svg-art.js"
import { croppedOf } from "./svg-crop.js"
import { artOf } from "./svg-drawing.js"
import { packed } from "./svg-pack.js"
import type { Rect } from "./svg-paint.js"
import { leave, leftOf, type Page, readSvg, type Refuser, type SvgSheet, type Tag, tagged } from "./svg-sheet.js"
import { type Placement, placement } from "./svg-space.js"
import { covers, inkOf } from "./svg-values.js"

export type SvgJob = {
  readonly svg: string
  readonly viewBox?: unknown
  readonly box?: unknown
  readonly slide: boolean
  readonly redraw: boolean
  readonly size: Page
  readonly theme: doom.Theme
  readonly fades: boolean
}
export type SvgLayer = Pick<Art, "id" | "name" | "box" | "opacity" | "props"> & {
  readonly masked?: true
  readonly children?: readonly SvgLayer[]
}
export type SvgPicture = {
  readonly layers: readonly SvgLayer[]
  readonly box: Rect
  readonly cropped: boolean
  readonly space: { readonly viewBox: readonly number[]; readonly box: Rect }
  readonly left: readonly string[]
  readonly cut: readonly string[]
}

const deepest = doom.limits.depth - 8
const furthest = 500_000
const counted = (value: number) => value.toLocaleString("en-US")

const beyond = (arts: readonly Art[]): Art | undefined =>
  arts.flatMap((art) => {
    const { x, y, w, h } = art.box
    const stroke = art.props?.stroke
    const weight = typeof stroke === "object" && "weight" in stroke ? stroke.weight : 0
    const inside = [x, y, x + w, y + h, weight].every((edge) => Math.abs(edge) <= furthest)
    return inside ? (beyond(art.children ?? []) ?? []) : [art]
  })[0]

const spills = (inner: Rect, outer: Rect) =>
  inner.x < outer.x - 0.5 ||
  inner.y < outer.y - 0.5 ||
  inner.x + inner.w > outer.x + outer.w + 0.5 ||
  inner.y + inner.h > outer.y + outer.h + 0.5

const depth = (art: Art): number => 1 + Math.max(0, ...(art.children ?? []).map(depth))

function compiled(at: Refuser, sheet: SvgSheet, { x, y, scale, tall }: Placement, under: Tag | undefined) {
  const children = under === undefined ? sheet.root.children : [under, ...sheet.root.children]
  const root = { ...sheet.root, children, name: "g", id: undefined }
  const matrix: doom.Matrix = [scale, 0, 0, tall, x, y]
  const drawn = artOf(sheet, root, { matrix, look: {}, clip: undefined, within: [] })
  sheet.written = 0
  const arts = packed(sheet, drawn)
  if (arts.length === 0)
    return at.refuse(
      "field",
      "Nothing in it is visible. Check fill, stroke, opacity and any clip-path, and that shapes are not all in defs.",
    )
  if (arts.some((art) => depth(art) > deepest))
    return at.refuse("limit", "Its groups nest too deep. Give fewer nested g elements an id.")
  const far = beyond(arts)
  if (far !== undefined)
    return at.refuse(
      "limit",
      `${tagged({ ...sheet.root, name: far.tag ?? "g", id: far.id })}: it reaches more than ${counted(furthest)} px from the slide. Clip it or draw it smaller.`,
    )
  const layers = layersIn(arts)
  if (layers >= doom.limits.elements)
    return at.refuse(
      "limit",
      `It makes ${counted(layers)} layers, and one slide holds fewer than ${counted(doom.limits.elements)}. Draw fewer shapes, and fade fewer of them.`,
    )
  unlessHeavy(sheet, sheet.root, bytesIn(arts))
  return { arts, drawn }
}

const lostBackground = "its background is not drawn. Draw it as a rect behind the rest"

function backgroundOf(sheet: SvgSheet, page: Rect | undefined, { x, y, scale, tall }: Placement): Tag | undefined {
  const raw = sheet.root.look["background-color"] ?? sheet.root.look.background
  if (raw === undefined || raw.trim() === "none") return undefined
  const ink = inkOf(raw)
  if (ink?.alpha === 0) return undefined
  if (ink === undefined || page === undefined) {
    leave(sheet, sheet.root, lostBackground)
    return undefined
  }
  const sides = { x: (page.x - x) / scale, y: (page.y - y) / tall, width: page.w / scale, height: page.h / tall }
  const look = Object.fromEntries(Object.entries(sides).map(([field, side]) => [field, String(side)]))
  const paint = { fill: raw, "fill-opacity": "1", stroke: "none", visibility: "visible" }
  return { name: "rect", id: undefined, look: { ...look, ...paint }, children: [] }
}

const layerOf = ({ id, name, box, opacity, props, mask, children }: Art): SvgLayer => ({
  ...(id === undefined ? {} : { id }),
  ...(name === undefined ? {} : { name }),
  box,
  opacity,
  ...(props === undefined ? {} : { props }),
  ...(mask === undefined ? {} : { masked: true }),
  ...(children === undefined ? {} : { children: children.map(layerOf) }),
})

export function converted(at: Refuser, { svg, viewBox, box, slide, redraw, size, theme, fades }: SvgJob): SvgPicture {
  const sheet = readSvg(at, { svg, theme, size, fades })
  const { view } = sheet
  const page = slide ? { x: 0, y: 0, ...size } : undefined
  const whole = viewBox === undefined && sheet.root.look.viewBox !== undefined ? page : undefined
  const target = (box ?? whole) as Rect | undefined
  const given = viewBox ?? (target !== undefined && view ? [view.x, view.y, view.w, view.h] : undefined)
  const aspect = sheet.root.look.preserveAspectRatio
  const placed = placement(at, given, target, aspect)
  const { x, y, scale, tall } = placed
  const spread = given === undefined ? undefined : target
  const seen = view && { x: x + view.x * scale, y: y + view.y * tall, w: view.w * scale, h: view.h * tall }
  const under = redraw ? undefined : backgroundOf(sheet, spread ?? seen, placed)
  const cover = spread !== undefined && covers(aspect)
  const shown = cover || under !== undefined ? (spread ?? seen) : seen
  const { arts, drawn: shapes } = compiled(at, sheet, placed, under)
  const drawn = union(arts.map((art) => art.box))
  const cropped =
    !redraw &&
    shown !== undefined &&
    (viewBox === undefined || cover) &&
    [drawn, ...arts.map((art) => art.ink)].some((each) => spills(each, shown))
  const around = cropped ? shown : drawn
  const [w, h] = [around.w || scale, around.h || tall]
  const cut = cropped ? croppedOf(shapes, shown, placed, page) : []
  return {
    layers: arts.map(layerOf),
    box: around,
    cropped,
    space: {
      viewBox: [(around.x - x) / scale, (around.y - y) / tall, w / scale, h / tall],
      box: { x: 0, y: 0, w, h },
    },
    left: [...leftOf(sheet), ...cut],
    cut,
  }
}

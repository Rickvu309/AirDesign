import { photoShadowName } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { TraceCrop } from "./deck-host.js"

type Image = Extract<doom.Paint, { readonly kind: "image" }>
type Rgb = readonly [number, number, number]
type Size = { readonly width: number; readonly height: number }
type Box = doom.Props["box"]

export function shownImage(node: doom.Node): Image | undefined {
  const shown = (doom.propOf(node, "fills") ?? []).filter((paint) => paint.visible !== false)
  return shown.findLast((paint): paint is Image & doom.Paint => paint.kind === "image")
}

export const shadowName = (picture: doom.Node) => photoShadowName(doom.propOf(picture, "name"))

export const isShadow = (layer: doom.Node, picture: doom.Node) => doom.propOf(layer, "name") === shadowName(picture)

export function photoLayer(view: doom.Doom, node: doom.Node): doom.Node | undefined {
  if (shownImage(node) !== undefined) return node
  const layers = node.type === "frame" ? doom.childrenOf(view, node.id) : []
  const inside = layers.filter((layer, at) => layers[at + 1] === undefined || !isShadow(layer, layers[at + 1]!))
  const [only] = inside
  return inside.length === 1 && only !== undefined && shownImage(only) !== undefined ? only : undefined
}

export function painted({ fit, crop }: Image, { w, h }: Box, { width, height }: Size): TraceCrop {
  if (fit === "crop" && crop !== undefined) {
    const [across, down] = [w / crop.w, h / crop.h]
    return {
      x: crop.w >= 1 ? 0 : ((w - across) * crop.x) / (1 - crop.w),
      y: crop.h >= 1 ? 0 : ((h - down) * crop.y) / (1 - crop.h),
      w: across,
      h: down,
    }
  }
  const scale = fit === "fit" ? Math.min(w / width, h / height) : Math.max(w / width, h / height)
  return { x: (w - width * scale) / 2, y: (h - height * scale) / 2, w: width * scale, h: height * scale }
}

function turnedInto(box: Box, inner: TraceCrop) {
  const x = box.flipH ? box.w - inner.x - inner.w : inner.x
  const y = box.flipV ? box.h - inner.y - inner.h : inner.y
  const turn = (box.rotation * Math.PI) / 180
  const [across, down] = [x + inner.w / 2 - box.w / 2, y + inner.h / 2 - box.h / 2]
  const middle = {
    x: box.x + box.w / 2 + across * Math.cos(turn) - down * Math.sin(turn),
    y: box.y + box.h / 2 + across * Math.sin(turn) + down * Math.cos(turn),
  }
  return { x: middle.x - inner.w / 2, y: middle.y - inner.h / 2, w: inner.w, h: inner.h, rotation: box.rotation }
}

export function shadowBox(image: Image, box: Box, size: Size, place: TraceCrop) {
  const whole = painted(image, box, size)
  const placed = turnedInto(box, {
    x: whole.x + place.x * whole.w,
    y: whole.y + place.y * whole.h,
    w: place.w * whole.w,
    h: place.h * whole.h,
  })
  const tenth = (value: number) => Math.round(value * 10) / 10
  const { x, y, w, h, rotation } = placed
  return { x: tenth(x), y: tenth(y), w: tenth(w), h: tenth(h), rotation }
}

const middleGrey = [128, 128, 128] as const

function paintColor(paint: doom.Paint, theme: doom.Theme): Rgb {
  if (paint.kind === "image") return middleGrey
  const colors = (paint.kind === "solid" ? [paint.color] : paint.stops.map((stop) => stop.color)).map((color) =>
    doom.channels(doom.resolveColor(color, theme)),
  )
  const mean = (channel: 0 | 1 | 2) => colors.reduce((sum, each) => sum + each[channel], 0) / colors.length
  return [mean(0), mean(1), mean(2)]
}

function surface(node: doom.Node, theme: doom.Theme): Rgb | undefined {
  const paint = (doom.propOf(node, "fills") ?? []).findLast(
    (each) => each.visible !== false && (each.opacity ?? 1) >= 0.5,
  )
  return paint === undefined ? undefined : paintColor(paint, theme)
}

export function groundUnder(view: doom.Doom, picture: doom.Node): Rgb {
  const { theme } = doom.deckOf(view)
  const box = doom.propOf(picture, "box")
  let foot = box === undefined ? undefined : { x: box.x + box.w / 2, y: box.y + box.h }
  for (let at = picture; ;) {
    const parent = view.nodes.get(doom.parentOf(at)?.id as doom.NodeId)
    if (parent === undefined || at.type === "slide") return doom.channels(theme.colors.background)
    const siblings = doom.childrenOf(view, parent.id)
    const under = siblings.slice(
      0,
      siblings.findIndex(({ id }) => id === at.id),
    )
    for (const each of under.toReversed()) {
      const other = doom.propOf(each, "box")
      if (foot === undefined || other === undefined || shownImage(each) !== undefined) continue
      const holds = foot.x >= other.x && foot.x <= other.x + other.w && foot.y >= other.y && foot.y <= other.y + other.h
      const color = holds ? surface(each, theme) : undefined
      if (color !== undefined) return color
    }
    const color = surface(parent, theme)
    if (color !== undefined) return color
    const frame = doom.propOf(parent, "box")
    if (foot !== undefined && frame !== undefined) foot = { x: foot.x + frame.x, y: foot.y + frame.y }
    at = parent
  }
}

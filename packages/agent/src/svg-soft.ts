import * as doom from "@airdesign/doom"

import { type Art, effectsOf, grown, layersIn, over, pathGeometry, union } from "./svg-art.js"
import type { Copy, Filter, Region } from "./svg-filter.js"
import { cutPath } from "./svg-cut.js"
import type { Rect } from "./svg-paint.js"
import { mapped, boxOutline } from "./svg-outline.js"
import { leave, type SvgSheet, tagged } from "./svg-sheet.js"
import { hexOf } from "./svg-values.js"
import { bounds } from "./path-box.js"

const lostUneven = "a blur wider one way than the other blurs both ways alike"
const lostRegion =
  "the blur or shadow runs on past the filter's region. A browser cuts it there, by default a tenth past the shape"
const seenReach = 1.6
const mostCopied = 20_000
const edge = 2
const softest = 1_000
const rounded = (value: number) => Math.round(value * 1e3) / 1e3

function spreadOf(sheet: SvgSheet, filter: Filter, [a, b, c, d]: doom.Matrix, [x, y]: Copy["deviation"]): number {
  const [across, down] = [Math.hypot(a * x, c * y), Math.hypot(b * x, d * y)]
  const lean = Math.abs(a * b * x * x + c * d * y * y)
  if (Math.abs(across - down) > 0.05 * Math.max(across, down) || lean > 0.05 * across * down)
    leave(sheet, filter.tag, lostUneven)
  return Math.min(softest / 2, Math.sqrt((across ** 2 + down ** 2) / 2))
}

const blurOf = (deviation: number): doom.Effect => ({ kind: "layerBlur", radius: rounded(2 * deviation) })

export const softened = (bands: readonly Art[], deviation: number) =>
  blurred(bands.length === 1 ? bands[0]! : wrapped(bands), deviation)

function blurred(art: Art, deviation: number): Art {
  if (deviation === 0) return art
  const ready = art.props?.effects === undefined ? art : wrapped([art])
  return {
    ...ready,
    ink: grown(ready.ink, 3 * deviation),
    props: { ...ready.props, effects: [blurOf(deviation)] },
  }
}

function wrapped(children: readonly Art[]): Art {
  return {
    box: union(children.map((art) => art.box)),
    ink: union(children.map((art) => art.ink)),
    opacity: 1,
    children,
  }
}

function inked(paint: doom.Paint, color: doom.Color): doom.Paint {
  if (paint.kind === "gradient" && paint.stops.some(({ opacity = 1 }) => opacity < 1))
    return { ...paint, stops: paint.stops.map((stop) => ({ ...stop, color })) }
  return { kind: "solid", color, ...(paint.opacity === undefined ? {} : { opacity: paint.opacity }) }
}

function copied(art: Art, dx: number, dy: number, color: doom.Color | undefined): Art {
  const move = ({ x, y, w, h }: Rect) => ({ x: x + dx, y: y + dy, w, h })
  const { id: _, name: __, tag: ___, props, children, ...rest } = art
  const { fills, strokes, effects, ...kept } = props ?? {}
  const paints = (list: readonly doom.Paint[]) => (color === undefined ? list : list.map((each) => inked(each, color)))
  const soft = effectsOf(effects).filter((effect) => color === undefined || effect.kind === "layerBlur")
  return {
    ...rest,
    box: move(art.box),
    ink: move(art.ink),
    props: {
      ...kept,
      ...(fills === undefined ? {} : { fills: paints(fills) }),
      ...(strokes === undefined ? {} : { strokes: paints(strokes) }),
      ...(soft.length === 0 ? {} : { effects: soft }),
    },
    ...(children === undefined ? {} : { children: children.map((child) => copied(child, dx, dy, color)) }),
  }
}

function solid({ props, children }: Art): boolean {
  const [fill, ...more] = props?.fills ?? []
  const opaque = fill?.kind === "solid" && (fill.opacity ?? 1) === 1
  return opaque && more.length === 0 && children === undefined && !props?.strokes && !props?.effects
}

type Placed = { readonly x: number; readonly y: number; readonly deviation: number }

function cutBy({ user, box }: Region, shape: Rect, copies: readonly Placed[], matrix: doom.Matrix): boolean {
  const held = user
    ? bounds(mapped(boxOutline(box), matrix))
    : { x: shape.x + box.x * shape.w, y: shape.y + box.y * shape.h, w: box.w * shape.w, h: box.h * shape.h }
  if (held === undefined) return true
  return copies.some(({ x, y, deviation }) => {
    const reach = grown({ ...shape, x: shape.x + x, y: shape.y + y }, seenReach * deviation - 1)
    return (
      reach.x < held.x || reach.y < held.y || reach.x + reach.w > held.x + held.w || reach.y + reach.h > held.y + held.h
    )
  })
}

export function filtered(sheet: SvgSheet, arts: readonly Art[], filter: Filter, matrix: doom.Matrix): readonly Art[] {
  const { copies, onTop, region } = filter
  if (arts.length === 0) return arts
  const placed = copies.map(({ deviation, dx, dy, ...copy }) => {
    const [x, y] = [matrix[0] * dx + matrix[2] * dy, matrix[1] * dx + matrix[3] * dy]
    return { ...copy, x, y, deviation: spreadOf(sheet, filter, matrix, deviation) }
  })
  const art = arts.length === 1 ? arts[0]! : wrapped(arts)
  sheet.copied += layersIn(arts) * placed.length
  if (sheet.copied > mostCopied)
    sheet.at.refuse(
      "limit",
      `${tagged(filter.tag)}: the filters copy more than ${mostCopied.toLocaleString("en-US")} layers. Give the filter to fewer shapes, and do not put one filter inside another.`,
    )
  if (region !== undefined && cutBy(region, art.box, placed, matrix)) leave(sheet, filter.tag, lostRegion)
  const [only, ...more] = placed
  if (only === undefined) return arts
  if (!onTop && more.length === 0 && only.color === undefined && only.x === 0 && only.y === 0 && only.alpha === 1)
    return [blurred(art, only.deviation)]
  if (onTop && more.length === 0 && only.color !== undefined && solid(art)) {
    const { color, x, y, deviation, alpha } = only
    const ink = over(art.ink, grown(copied(art, x, y, color).ink, 3 * deviation))
    const effect: doom.Effect = {
      kind: "dropShadow",
      color,
      x: rounded(x),
      y: rounded(y),
      blur: rounded(2 * deviation),
      spread: 0,
      ...(alpha < 1 ? { opacity: rounded(alpha) } : {}),
    }
    return [{ ...art, ink, props: { ...art.props, effects: [effect] } }]
  }
  const { id, name, opacity, ...body } = art
  const own = { ...body, opacity: 1 }
  const under = placed.map(({ x, y, color, alpha, deviation }) => {
    const copy = blurred(copied(own, x, y, color), deviation)
    return { ...copy, name: color === undefined ? "Glow" : "Shadow", opacity: alpha }
  })
  return [{ ...wrapped([...under, ...(onTop ? [own] : [])]), id, name, opacity }]
}

export function clippedAfter(
  sheet: SvgSheet,
  arts: readonly Art[],
  clip: string | undefined,
  tag = sheet.root,
): readonly Art[] {
  if (clip === undefined || arts.length === 0) return arts
  const segments = doom.pathSegments(clip)
  const box = bounds(segments)
  if (box === undefined) return []
  const ink = union(arts.map((art) => art.ink))
  const { x, y, w, h } = ink
  if (cutPath(sheet, tag, `M${x} ${y}h${w}v${h}h${-w}Z`, clip, { keep: "outside" }) === "") return arts
  const mask: Art = {
    box,
    ink: box,
    opacity: 1,
    props: {
      mask: true,
      fills: [{ kind: "solid", color: hexOf([0, 0, 0]) }],
      geometry: pathGeometry(sheet, tag, segments, box),
    },
  }
  const left = Math.max(box.x, x)
  const top = Math.max(box.y, y)
  const [across, down] = [Math.min(box.x + box.w, x + w) - left, Math.min(box.y + box.h, y + h) - top]
  if (across <= 0 || down <= 0) return []
  return [
    {
      mask: clip,
      box: grown(box, edge),
      props: { clip: true },
      ink: { x: left, y: top, w: across, h: down },
      opacity: 1,
      children: [mask, ...arts],
    },
  ]
}

export function sharedClips(arts: readonly Art[]): Art[] {
  const out: Art[] = []
  for (const art of arts) {
    const last = out.at(-1)
    if (art.mask === undefined || last?.mask !== art.mask) out.push(art)
    else
      out[out.length - 1] = {
        ...last,
        ink: over(last.ink, art.ink),
        children: [...last.children!, ...art.children!.slice(1)],
      }
  }
  return out
}

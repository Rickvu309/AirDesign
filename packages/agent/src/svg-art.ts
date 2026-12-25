import * as doom from "@airdesign/doom"

import type { Rect } from "./svg-paint.js"
import { type SvgSheet, type Tag, tagged } from "./svg-sheet.js"
import { normalized, type Segment } from "./path-box.js"

export type Art = {
  readonly tag?: string
  readonly id?: string | undefined
  readonly name?: string | undefined
  readonly box: Rect
  readonly ink: Rect
  readonly opacity: number
  readonly mask?: string
  readonly props?: Partial<doom.Props>
  readonly children?: readonly Art[]
}

export const grown = ({ x, y, w, h }: Rect, by: number): Rect => ({
  x: x - by,
  y: y - by,
  w: w + 2 * by,
  h: h + 2 * by,
})

export function union(boxes: readonly Rect[]): Rect {
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  }
}

export const over = (a: Rect, b: Rect) => union([a, b])

const longest = 16
const mostWritten = 3_000_000
const layerBytes = 350
const megabytes = (bytes: number) => (bytes / 1e6).toFixed(1).replace(/\.0$/, "")

const charsOf = (geometry: doom.Geometry | undefined) =>
  geometry?.kind === "path" ? (geometry.more ?? []).reduce((sum, d) => sum + d.length, geometry.d.length) : 0

type Nested = { readonly children?: readonly Nested[] }

export const layersIn = (arts: readonly Nested[]): number =>
  arts.reduce((sum, art) => sum + 1 + layersIn(art.children ?? []), 0)

type Weighed = Pick<Art, "props"> & { readonly children?: readonly Weighed[] }

export const bytesIn = (arts: readonly Weighed[]): number =>
  arts.reduce(
    (sum, { props: { geometry, ...props } = {}, children = [] }) =>
      sum + layerBytes + charsOf(geometry) + JSON.stringify(props).length + bytesIn(children),
    0,
  )

export function unlessHeavy(sheet: SvgSheet, tag: Tag, bytes: number): void {
  if (bytes > mostWritten)
    sheet.at.refuse(
      "limit",
      `${tagged(tag)}: the drawing adds more than ${megabytes(mostWritten)} MB to the deck by here, and one drawing takes no more. Each use stores its own copy of the outline. Draw with fewer points, or repeat fewer shapes.`,
    )
}
const counted = (value: number) => value.toLocaleString("en-US")

export function pathGeometry(
  sheet: SvgSheet,
  tag: Tag,
  segments: readonly Segment[],
  box: Rect,
  evenodd = false,
): doom.Geometry {
  const { d } = normalized(segments, box) ?? { d: "" }
  const pieces = [""]
  for (const command of d.match(/[A-Z][^A-Z]*/g) ?? []) {
    if (pieces.at(-1)!.length + command.length > doom.pathLimit) pieces.push("")
    pieces[pieces.length - 1] += command
  }
  if (pieces.length > longest) {
    const points = segments.filter(({ kind }) => kind !== "close").length
    const held = Math.floor((points * longest * doom.pathLimit) / d.length / 100) * 100
    return sheet.at.refuse(
      "limit",
      `${tagged(tag)} has ${counted(points)} points, and one shape with points like these holds about ${counted(held)} (${counted(longest * doom.pathLimit)} characters of path). Draw it with fewer points, or split it into shapes.`,
    )
  }
  sheet.written += d.length
  unlessHeavy(sheet, tag, sheet.written)
  const [first = "", ...more] = pieces
  return {
    kind: "path",
    d: first,
    ...(evenodd ? { fillRule: "evenodd" as const } : {}),
    ...(more.length > 0 ? { more } : {}),
  }
}

export const effectsOf = (effects: doom.Props["effects"] | undefined): readonly doom.Effect[] =>
  typeof effects === "object" ? effects : []

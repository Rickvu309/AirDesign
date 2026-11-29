import { deckOf } from "./deck-of.js"
import type { NodeId } from "./ids.js"
import type { Align9, Layout, Sizing } from "./layout.js"
import { lineRoute, routeBox } from "./line-ends.js"
import { apply, boxMatrix, fitShift, identity, unfittedBox } from "./matrix.js"
import type { Measure } from "./measure.js"
import type { Props, PropName } from "./props.js"
import type { Box, GroupFit, LayoutBox } from "./resolved.js"
import { cellsOf, offsetOf, spanOf, tracksOf } from "./grid-cells.js"
import { graphEdges } from "./graph-routes.js"
import { plateSize } from "./line-label.js"
import { type GraphChild, graphBoxes } from "./solve-graph.js"
import { plotBoxes } from "./solve-plot.js"
import type { Node, Doom } from "./doom.js"
import type { Theme } from "./theme.js"

type LayoutMeasure = (...args: [...Parameters<Measure>, NodeId]) => ReturnType<Measure>

type Size = { readonly w: number; readonly h: number; readonly fit?: GroupFit }
type Range = readonly [least: number, most: number]
type Mode = Sizing["w"]
type Context = {
  readonly doom: Doom
  readonly theme: Theme
  readonly measure: LayoutMeasure
  readonly sizes: Map<string, Size>
  readonly showHidden?: NodeId
}
type Placed = { readonly id: NodeId; readonly box: LayoutBox }
type Plan = { readonly size: Size; readonly kids: readonly Placed[] }
type Flow = Extract<Layout, { mode: "row" | "column" }>
type Grid = Extract<Layout, { mode: "grid" }>
type Plot = Extract<Layout, { mode: "plot" }>
type Graph = Extract<Layout, { mode: "graph" }>

const nothing: Box = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false }
const factor = { top: 0, left: 0, center: 0.5, bottom: 1, right: 1 } as const

const prop = <K extends PropName>(node: Node, key: K): Props[K] | undefined => (node as Partial<Props>)[key]
const storedBox = (node: Node): Box => prop(node, "box") ?? nothing
const layoutOf = (node: Node): Layout => prop(node, "layout") ?? { mode: "none" }
const isLine = (node: Node) => prop(node, "geometry")?.kind === "line"

function freeGroup(node: Node): boolean {
  const sizing = prop(node, "sizing")
  return (
    node.type === "frame" &&
    sizing?.w === "hug" &&
    sizing.h === "hug" &&
    layoutOf(node).mode === "none" &&
    (prop(node, "fills") ?? []).length === 0 &&
    (prop(node, "strokes") ?? []).length === 0 &&
    prop(node, "clip") !== true &&
    prop(node, "mask") !== true
  )
}

function modes(node: Node): { readonly w: Mode; readonly h: Mode } {
  const sizing = prop(node, "sizing") ?? { w: "fixed", h: "fixed" }
  const resize = node.type === "shape" ? prop(node, "text")?.resize : undefined
  return {
    w: sizing.w !== "fixed" ? sizing.w : resize === "widthAndHeight" ? "hug" : "fixed",
    h: sizing.h !== "fixed" ? sizing.h : resize === "height" || resize === "widthAndHeight" ? "hug" : "fixed",
  }
}

function pinned(node: Node): number {
  const text = node.type === "shape" ? prop(node, "text") : undefined
  return text?.resize === "height" ? factor[text.alignV] : 0
}

function childrenOf(context: Context, id: NodeId): readonly Node[] {
  return (context.doom.children.get(id) ?? []).flatMap((child) => {
    const node = context.doom.nodes.get(child)
    if (node === undefined) return []
    if (context.showHidden !== id && prop(node, "hidden") === true) return []
    return [node]
  })
}

function sizeOf(context: Context, node: Node, forcedW: number | null, forcedH: number | null): Size {
  const key = `${node.id}|${String(forcedW)}|${String(forcedH)}`
  const known = context.sizes.get(key)
  if (known !== undefined) return known
  const size = naturalSize(context, node, forcedW, forcedH)
  context.sizes.set(key, size)
  return size
}

function rangesOf(node: Node): { readonly w: Range; readonly h: Range } {
  const sizing = prop(node, "sizing")
  return { w: [sizing?.minW ?? 0, sizing?.maxW ?? Infinity], h: [sizing?.minH ?? 0, sizing?.maxH ?? Infinity] }
}

const held = (value: number, [least, most]: Range) => Math.min(Math.max(value, least), most)

function naturalSize(context: Context, node: Node, forcedW: number | null, forcedH: number | null): Size {
  if ((forcedW !== null || forcedH !== null) && freeGroup(node)) return sizeOf(context, node, null, null)
  const mode = modes(node)
  const stored = storedBox(node)
  const range = rangesOf(node)
  const pinned = (value: number | null, axis: Range) => (value === null ? null : held(value, axis))
  const w = pinned(forcedW ?? (mode.w === "fixed" ? stored.w : null), range.w)
  const h = pinned(forcedH ?? (mode.h === "fixed" ? stored.h : null), range.h)
  const first = contentSize(context, node, w, h)
  const wide = held(first.w, range.w)
  const sized = wide === first.w ? first : contentSize(context, node, wide, h)
  return { ...sized, h: held(sized.h, range.h) }
}

function contentSize(context: Context, node: Node, w: number | null, h: number | null): Size {
  if (w !== null && h !== null) return { w, h }
  if (node.type === "frame") return plan(context, node, w, h).size
  const text = prop(node, "text")
  const stored = storedBox(node)
  if (text === undefined) return { w: w ?? stored.w, h: h ?? stored.h }
  const measured = context.measure(text, context.theme, w, undefined, node.id)
  return { w: w ?? measured.w, h: h ?? measured.h }
}

function fillShares<T>(fills: readonly T[], room: number, range: (fill: T) => Range): ReadonlyMap<T, number> {
  const shares = new Map<T, number>()
  let open = fills
  let left = room
  for (;;) {
    const even = open.length === 0 ? 0 : Math.max(0, left) / open.length
    const stopped = open.filter((fill) => held(even, range(fill)) !== even)
    if (stopped.length === 0) {
      for (const fill of open) shares.set(fill, even)
      return shares
    }
    for (const fill of stopped) {
      shares.set(fill, held(even, range(fill)))
      left -= shares.get(fill)!
    }
    open = open.filter((fill) => !shares.has(fill))
  }
}

function place(node: Node, x: number, y: number, size: Size, flowing = false): Placed {
  const box = { ...storedBox(node), x, y, ...size }
  if (flowing || size.fit === undefined) return { id: node.id, box }
  const shift = fitShift(box, size.fit)
  return { id: node.id, box: { ...box, x: x + shift.x, y: y + shift.y } }
}

function alignOf(align: Align9, horizontal: boolean): readonly [main: number, cross: number] {
  const [vertical = "top", across = "left"] = align.split("-") as [keyof typeof factor, keyof typeof factor]
  return horizontal ? [factor[across], factor[vertical]] : [factor[vertical], factor[across]]
}

type Item = { readonly node: Node; readonly mode: Mode; readonly crossMode: Mode; readonly main: number }

function flowPlan(context: Context, layout: Flow, flow: readonly Node[], w: number | null, h: number | null): Plan {
  const horizontal = layout.mode === "row"
  const { padding, gap } = layout
  const padMain = horizontal ? padding.l + padding.r : padding.t + padding.b
  const padCross = horizontal ? padding.t + padding.b : padding.l + padding.r
  const outerMain = horizontal ? w : h
  const outerCross = horizontal ? h : w
  const innerCross = outerCross === null ? null : Math.max(0, outerCross - padCross)
  const innerMain = outerMain === null ? null : Math.max(0, outerMain - padMain)
  const [mainShare, crossShare] = alignOf(layout.align, horizontal)
  const along = (size: Size) => (horizontal ? size.w : size.h)
  const across = (size: Size) => (horizontal ? size.h : size.w)
  const items: Item[] = flow.map((node) => {
    const mode = modes(node)
    const crossMode = horizontal ? mode.h : mode.w
    const forced = crossMode === "fill" ? innerCross : null
    return {
      node,
      mode: horizontal ? mode.w : mode.h,
      crossMode,
      main: along(sizeOf(context, node, horizontal ? null : forced, horizontal ? forced : null)),
    }
  })
  const lines: Item[][] = [[]]
  let running = 0
  for (const item of items) {
    const line = lines[lines.length - 1]!
    const next = running + (line.length > 0 ? gap : 0) + item.main
    if (layout.wrap === true && innerMain !== null && line.length > 0 && next > innerMain) {
      lines.push([item])
      running = item.main
    } else {
      line.push(item)
      running = next
    }
  }
  const sized = lines.map((line) => {
    const fills = line.filter((item) => item.mode === "fill")
    const used = line.reduce((sum, item) => sum + (item.mode === "fill" ? 0 : item.main), 0) + gap * (line.length - 1)
    const shares =
      innerMain === null
        ? new Map<Item, number>()
        : fillShares(fills, innerMain - used, (item) => rangesOf(item.node)[horizontal ? "w" : "h"])
    return line.map((item) => {
      const main = shares.get(item) ?? item.main
      const natural = sizeOf(context, item.node, horizontal ? main : null, horizontal ? null : main)
      return { item, main, cross: across(natural) }
    })
  })
  const lineCross = sized.map((line) => line.reduce((most, entry) => Math.max(most, entry.cross), 0))
  const crossTotal = lineCross.reduce((sum, size) => sum + size, 0) + gap * (lines.length - 1)
  const finalCross = outerCross ?? crossTotal + padCross
  const spaceCross = lines.length === 1 ? finalCross - padCross : null
  const kids: Placed[] = []
  const mains: number[] = []
  let crossAt = horizontal ? padding.t : padding.l
  for (const [index, line] of sized.entries()) {
    const used = line.reduce((sum, entry) => sum + entry.main, 0) + gap * (line.length - 1)
    mains.push(used)
    const room = (spaceCross ?? lineCross[index]!) as number
    let mainAt =
      (horizontal ? padding.l : padding.t) + (innerMain === null ? 0 : mainShare * Math.max(0, innerMain - used))
    for (const { item, main, cross } of line) {
      const filled = item.crossMode === "fill"
      const final = filled
        ? sizeOf(context, item.node, horizontal ? main : room, horizontal ? room : main)
        : sizeOf(context, item.node, horizontal ? main : cross, horizontal ? cross : main)
      const crossOffset = crossShare * Math.max(0, room - across(final))
      kids.push(
        horizontal
          ? place(item.node, mainAt, crossAt + crossOffset, final, true)
          : place(item.node, crossAt + crossOffset, mainAt, final, true),
      )
      mainAt += main + gap
    }
    crossAt += lineCross[index]! + gap
  }
  const mainTotal = Math.max(0, ...mains) + padMain
  return {
    size: horizontal ? { w: outerMain ?? mainTotal, h: finalCross } : { w: finalCross, h: outerMain ?? mainTotal },
    kids,
  }
}

function gridPlan(context: Context, layout: Grid, flow: readonly Node[], w: number | null, h: number | null): Plan {
  const { padding, gap } = layout
  const cells = cellsOf(layout, flow)
  const rowCount = Math.max(layout.rows.length, ...cells.map((cell) => cell.row + cell.rows))
  const rowTracks = [...layout.rows, ...Array.from({ length: rowCount - layout.rows.length }, () => "hug" as const)]
  const innerW = w === null ? null : Math.max(0, w - padding.l - padding.r)
  const innerH = h === null ? null : Math.max(0, h - padding.t - padding.b)
  const natural = new Map(cells.map((cell) => [cell.node.id, sizeOf(context, cell.node, null, null)] as const))
  const columns = tracksOf(layout.columns, innerW, gap, (index) =>
    Math.max(
      0,
      ...cells.filter((cell) => cell.col === index && cell.cols === 1).map((cell) => natural.get(cell.node.id)!.w),
    ),
  )
  const rows = tracksOf(rowTracks, innerH, gap, (index) =>
    Math.max(
      0,
      ...cells
        .filter((cell) => cell.row === index && cell.rows === 1)
        .map((cell) => {
          const fillW = modes(cell.node).w === "fill"
          return sizeOf(context, cell.node, fillW ? spanOf(columns, cell.col, cell.cols, gap) : null, null).h
        }),
    ),
  )
  const kids = cells.map((cell) => {
    const mode = modes(cell.node)
    const width = spanOf(columns, cell.col, cell.cols, gap)
    const height = spanOf(rows, cell.row, cell.rows, gap)
    const size = sizeOf(context, cell.node, mode.w === "fill" ? width : null, mode.h === "fill" ? height : null)
    return place(
      cell.node,
      padding.l + offsetOf(columns, cell.col, gap),
      padding.t + offsetOf(rows, cell.row, gap),
      size,
      true,
    )
  })
  return {
    size: {
      w: w ?? spanOf(columns, 0, columns.length, gap) + padding.l + padding.r,
      h: h ?? spanOf(rows, 0, rows.length, gap) + padding.t + padding.b,
    },
    kids,
  }
}

function plotPlan(
  context: Context,
  layout: Plot,
  container: Node,
  flow: readonly Node[],
  w: number | null,
  h: number | null,
): Plan {
  const stored = storedBox(container)
  const size = { w: w ?? stored.w, h: h ?? stored.h }
  const children = flow.map((node) => {
    const mode = modes(node)
    return { node, place: prop(node, "plot") ?? {}, fills: { w: mode.w === "fill", h: mode.h === "fill" } }
  })
  const boxes = plotBoxes(layout, children, size.w, size.h, (node, forcedW, forcedH) =>
    sizeOf(context, node, forcedW, forcedH),
  )
  return {
    size,
    kids: boxes.map(({ node, x, y, w, h }) => {
      const range = rangesOf(node)
      const kept = { w: held(w, range.w), h: held(h, range.h) }
      const [across, down] = alignOf(prop(node, "plot")?.align ?? "center-center", true)
      return place(node, x + (w - kept.w) * across, y + (h - kept.h) * down, kept, true)
    }),
  }
}

function within(context: Context, node: Node, size: Size): (target: NodeId) => Box | undefined {
  const own: Box = { ...nothing, w: size.w, h: size.h }
  let inner: Map<NodeId, LayoutBox> | undefined
  return (target) => {
    if (target === node.id) return own
    if (inner === undefined) {
      inner = new Map()
      if (node.type === "frame") arrange(context, inner, node, size.w, size.h)
    }
    const box = inner.get(target)
    if (box === undefined) return undefined
    let { x, y } = box
    for (let at = prop(context.doom.nodes.get(target)!, "parent"); at != null && at.id !== node.id;) {
      const up = inner.get(at.id)
      if (up === undefined) return undefined
      x += up.x
      y += up.y
      at = prop(context.doom.nodes.get(at.id)!, "parent")
    }
    return { ...box, x, y }
  }
}

function graphPlan(
  context: Context,
  layout: Graph,
  container: Node,
  flow: readonly Node[],
  w: number | null,
  h: number | null,
): Plan {
  const children: readonly GraphChild[] = flow.map((node) => {
    const mode = modes(node)
    return { node, place: prop(node, "graph") ?? { rank: 0 }, fills: { w: mode.w === "fill", h: mode.h === "fill" } }
  })
  const lines = childrenOf(context, container.id).filter(isLine)
  const plates = new Map(
    lines.flatMap((line) => {
      const text = prop(line, "text")
      if (text === undefined || text.chars === "") return []
      return [[line.id, plateSize(context.measure(text, context.theme, null, undefined, line.id))] as const]
    }),
  )
  const solved = graphBoxes(
    layout,
    children,
    graphEdges(context.doom, container.id, children, lines),
    plates,
    w,
    h,
    (node, forcedW, forcedH) => sizeOf(context, node, forcedW, forcedH),
    (node, size) => within(context, node, size),
  )
  return {
    size: solved.size,
    kids: solved.boxes.map((box, at) => place(children[at]!.node, box.x, box.y, { w: box.w, h: box.h }, true)),
  }
}

function groupSize(kids: readonly Placed[], size: Size): Size {
  if (!kids.some(({ box }) => box.rotation % 360 !== 0 || box.fit !== undefined)) return size
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  let restW = 0
  let restH = 0
  for (const { box } of kids) {
    const rest = unfittedBox(box)
    restW = Math.max(restW, rest.x + (box.fit === undefined ? box.w : box.fit.pivot.x * 2))
    restH = Math.max(restH, rest.y + (box.fit === undefined ? box.h : box.fit.pivot.y * 2))
    const matrix = boxMatrix(identity, box)
    for (const corner of [
      { x: 0, y: 0 },
      { x: box.w, y: 0 },
      { x: 0, y: box.h },
      { x: box.w, y: box.h },
    ]) {
      const point = apply(matrix, corner)
      left = Math.min(left, point.x)
      top = Math.min(top, point.y)
      right = Math.max(right, point.x)
      bottom = Math.max(bottom, point.y)
    }
  }
  return {
    w: right - left,
    h: bottom - top,
    fit: { origin: { x: left, y: top }, pivot: { x: restW / 2, y: restH / 2 } },
  }
}

function plan(context: Context, container: Node, w: number | null, h: number | null): Plan {
  const layout = layoutOf(container)
  const children = childrenOf(context, container.id).filter((child) => !isLine(child))
  const flowing = layout.mode === "none" ? [] : children.filter((child) => prop(child, "absolute") !== true)
  const loose = children.filter((child) => !flowing.includes(child))
  const freed = loose.map((child) => {
    const stored = storedBox(child)
    const size = sizeOf(context, child, null, null)
    return place(child, stored.x, stored.y + (stored.h - size.h) * pinned(child), size)
  })
  const arranged =
    layout.mode === "none"
      ? { size: { w: 0, h: 0 }, kids: [] as readonly Placed[] }
      : layout.mode === "grid"
        ? gridPlan(context, layout, flowing, w, h)
        : layout.mode === "plot"
          ? plotPlan(context, layout, container, flowing, w, h)
          : layout.mode === "graph"
            ? graphPlan(context, layout, container, flowing, w, h)
            : flowPlan(context, layout, flowing, w, h)
  const extent = (pick: (box: Box) => number) => Math.max(0, ...freed.map(({ box }) => pick(box)))
  const own =
    layout.mode === "none"
      ? { w: w ?? extent((box) => box.x + box.w), h: h ?? extent((box) => box.y + box.h) }
      : arranged.size
  return {
    size: w === null && h === null && freeGroup(container) ? groupSize(freed, own) : own,
    kids: [...arranged.kids, ...freed],
  }
}

function arrange(
  context: Context,
  boxes: Map<NodeId, LayoutBox>,
  node: Node,
  w: number,
  h: number,
  path?: readonly NodeId[],
): void {
  for (const kid of plan(context, node, w, h).kids) {
    boxes.set(kid.id, kid.box)
    const child = context.doom.nodes.get(kid.id)
    if (child?.type === "frame" && (path === undefined || path[0] === kid.id))
      arrange(context, boxes, child, kid.box.w, kid.box.h, path?.slice(1))
  }
}

function placeHidden(context: Context, boxes: Map<NodeId, LayoutBox>, node: Node): void {
  const inclusive: Context = { ...context, showHidden: node.id }
  const mode = modes(node)
  const laid = boxes.get(node.id)
  const w = mode.w === "hug" ? null : (laid?.w ?? null)
  const h = mode.h === "hug" ? null : (laid?.h ?? null)
  for (const kid of plan(inclusive, node, w, h).kids) {
    const child = context.doom.nodes.get(kid.id)
    if (!boxes.has(kid.id)) {
      boxes.set(kid.id, kid.box)
      if (child?.type === "frame") arrange(context, boxes, child, kid.box.w, kid.box.h)
    }
    if (child?.type === "frame") placeHidden(context, boxes, child)
  }
}

function lines(context: Context, boxes: Map<NodeId, Box>, id: NodeId): void {
  for (const child of childrenOf(context, id)) {
    if (isLine(child)) {
      const geometry = prop(child, "geometry")
      if (geometry?.kind === "line") {
        boxes.set(
          child.id,
          routeBox(lineRoute(context.doom, boxes, id, geometry, child.id), geometry.route === "curve"),
        )
      }
    } else lines(context, boxes, child.id)
  }
}

export function solveLayout(
  doom: Doom,
  root: NodeId,
  measure: LayoutMeasure,
  path?: readonly NodeId[],
): ReadonlyMap<NodeId, LayoutBox> {
  const node = doom.nodes.get(root)
  const boxes = new Map<NodeId, LayoutBox>()
  if (node === undefined) return boxes
  const { theme, size } = deckOf(doom)
  const context = { doom, theme, measure, sizes: new Map<string, Size>() }
  if (node.type === "slide") {
    boxes.set(root, { ...nothing, w: size.w, h: size.h })
    arrange(context, boxes, node, size.w, size.h, path)
  } else {
    const own = sizeOf(context, node, null, null)
    const { x, y } = storedBox(node)
    boxes.set(root, place(node, x, y, own).box)
    arrange(context, boxes, node, own.w, own.h, path)
  }
  if (path === undefined) {
    placeHidden(context, boxes, node)
    lines(context, boxes, root)
  }
  return boxes
}

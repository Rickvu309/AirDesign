import { drawBlock, type LayoutFrame, type Place, quote } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { textLayer } from "../../parts/index.js"
import type { ZonePart } from "../zones/index.js"
import type { ZoneLink } from "../zones/index.js"

export const dfdRoles = ["entity", "process", "store"] as const
export type DfdPart = Pick<ZonePart, "name" | "number"> & { readonly type: (typeof dfdRoles)[number] }
export type DfdLink = Pick<ZoneLink, "from" | "to"> & Required<Pick<ZoneLink, "says">>

type Point = { readonly x: number; readonly y: number }
type Rect = Point & { readonly w: number; readonly h: number }
export type DfdCell = { readonly column: number; readonly row: number }
type Cell = DfdCell
type Grid = { readonly columns: number; readonly rows: number }
type Side = "left" | "right" | "up" | "down"
export type DfdWire = { readonly from: Point; readonly to: Point }
type Wire = DfdWire
type Flow = Wire & { readonly labelLeft: boolean }
type DfdPlaceable = (part: DfdPart, cell: DfdCell, placed: ReadonlyMap<string, DfdCell>) => boolean
type DfdLabelAt = (
  link: DfdLink,
  line: DfdWire,
  nodes: ReadonlyMap<string, Rect>,
) => (Point & { readonly w: number }) | undefined
type Spacing = {
  readonly cellW: number
  readonly minimumCellH: number
  readonly top: number
  readonly entityHeight: number
  readonly gapX: number
  readonly gapY: number
  readonly labelHeight: number
  readonly labelInset: number
  readonly labelWidth: number
  readonly parallelGap: number
  readonly stub: number
  readonly names?: "body" | "body2" | "caption"
}
type Ports = { readonly link: DfdLink; readonly inside: string; readonly incoming: boolean }

const fixed = { w: "fixed", h: "fixed" } as const

export const dfdBox = (x: number, y: number, w: number, h: number) => ({
  x,
  y,
  w,
  h,
  rotation: 0,
  flipH: false,
  flipV: false,
})

const placed = ({ x, y, w, h }: Rect): Place => ({ box: dfdBox(x, y, w, h), sizing: fixed })

const direction = (from: Point, to: Point): Side =>
  from.x === to.x ? (from.y < to.y ? "down" : "up") : from.x < to.x ? "right" : "left"

const dfdNodeName = (name: string) => `DFD node: ${name}`
export const dfdLinkName = ({ from, to, says }: DfdLink) => `Payload: ${from} → ${to} (${says})`

const neighbors = (from: Cell, to: Cell) => Math.abs(from.column - to.column) + Math.abs(from.row - to.row) === 1

function cellsOf({ columns, rows }: Grid): readonly Cell[] {
  return Array.from({ length: columns * rows }, (_, index) => ({
    column: index % columns,
    row: Math.floor(index / columns),
  }))
}

function arrange(
  parts: readonly DfdPart[],
  links: readonly DfdLink[],
  ports: readonly Ports[],
  grid: Grid,
  placeable?: DfdPlaceable,
) {
  const cells = cellsOf(grid)
  const layout = new Map<string, Cell>()
  const roles = new Map(parts.map(({ name, type }) => [name, type]))
  const boundarySides = () => {
    const sides = new Map<DfdLink, "left" | "right">()
    const used = new Set<string>()
    for (const { link, incoming, inside } of ports) {
      const { column, row } = layout.get(inside)!
      const order = incoming ? (["left", "right"] as const) : (["right", "left"] as const)
      const side = order.find((side) => {
        if (roles.get(inside) === "store" || used.has(`${row}/${side}`)) return false
        return [...layout.values()].every(
          (cell) => cell.row !== row || (side === "left" ? cell.column >= column : cell.column <= column),
        )
      })
      if (side === undefined) return undefined
      used.add(`${row}/${side}`)
      sides.set(link, side)
    }
    return sides
  }
  function search(index: number): ReturnType<typeof boundarySides> {
    const part = parts[index]
    if (part === undefined) return boundarySides()
    for (const cell of cells) {
      if ([...layout.values()].includes(cell)) continue
      if (placeable !== undefined && !placeable(part, cell, layout)) continue
      const fits = links.every(({ from, to }) => {
        const opposite = from === part.name ? to : to === part.name ? from : undefined
        const other = opposite === undefined ? undefined : layout.get(opposite)
        return (
          other === undefined ||
          (neighbors(cell, other) &&
            ((part.type !== "store" && roles.get(opposite!) !== "store") || cell.column === other.column))
        )
      })
      if (!fits) continue
      layout.set(part.name, cell)
      const next = search(index + 1)
      if (next !== undefined) return next
      layout.delete(part.name)
    }
  }
  const sides = search(0)
  return sides === undefined ? undefined : { layout, sides }
}

function label(
  kit: Kit,
  name: string,
  text: string,
  rect: Rect,
  align: "left" | "center" | "right" = "center",
  alignV: "top" | "center" | "bottom" = "center",
  lit = false,
) {
  const words = kit.part(
    "label",
    {
      name,
      text,
      size: "caption",
      align,
      alignV: alignV === "top" ? "top" : "center",
      ...(lit ? { emphasis: "emphasised" as const } : {}),
    },
    placed(rect),
  )
  const props = words.props
  return alignV === "bottom" && typeof props?.text === "object"
    ? drawBlock({ type: words.type, name, props: { ...props, text: { ...props.text, alignV } } })
    : words
}

function drawNode(
  kit: Kit,
  part: DfdPart,
  rect: Rect,
  style: NonNullable<Spacing["names"]>,
  refuse: (field: string, note: string) => never,
): LayoutFrame {
  const { name, type, number = "" } = part
  const local = { ...rect, x: 0, y: 0 }
  const inset = kit.number("{space.150}")
  const process = type === "process"
  const labelW = process ? rect.w * Math.SQRT1_2 : rect.w - inset * 2
  const title = kit.labelSize(`**${name}**`, style, labelW)
  const numberH = number === "" ? 0 : kit.labelSize(number, "caption", labelW).h
  if (numberH + title.h > (process ? rect.h * Math.SQRT1_2 + inset : rect.h))
    return refuse("elements", `shorten the name ${quote(name)} to fit its DFD symbol`)
  const said = textLayer(
    {
      name: `Name: ${name}`,
      text: `${number === "" ? "" : `${number}\n`}**${name}**`,
      emphasis: "default",
      align: "center",
    },
    { style, alignV: "center" },
  )
  const written = said.props?.text
  const spans =
    typeof written === "object" && number !== ""
      ? [
          { end: number.length, color: { var: "text2" as const }, size: "{size.24}" as const },
          { end: written.chars.length, bold: true },
        ]
      : undefined
  const ink = [{ kind: "solid" as const, color: { var: "text2" as const } }]
  const edge = { weight: "{stroke.thin}" as const, align: "inside" as const, dash: "solid" as const }
  const geometry =
    type === "process"
      ? { kind: "ellipse" as const }
      : type === "store"
        ? { kind: "path" as const, d: "M0 0H1 M0 1H1" }
        : { kind: "rect" as const }
  return {
    type: "frame",
    name: dfdNodeName(name),
    props: placed(rect),
    children: [
      drawBlock({
        ...said,
        name: process ? `Process: ${name}` : type === "store" ? `Store: ${name}` : `Entity: ${name}`,
        props: {
          ...said.props,
          ...placed(local),
          geometry,
          strokes: ink,
          stroke: type === "store" ? { ...edge, align: "center" } : edge,
          ...(typeof written === "object"
            ? {
                text: {
                  ...written,
                  ...(spans === undefined ? {} : { spans }),
                  resize: "fixed",
                  padding: process ? { t: 0, r: 0, b: 0, l: 0 } : { t: 0, r: inset, b: 0, l: inset },
                },
              }
            : {}),
        },
      }),
    ],
  }
}

function litArrow(arrow: ReturnType<Kit["part"]>, lit: boolean, heavy: number) {
  const stroke = arrow.props?.stroke
  if (!lit || typeof stroke !== "object") return arrow
  return drawBlock({
    type: arrow.type,
    name: arrow.name,
    props: { ...arrow.props, stroke: { ...stroke, weight: heavy } },
  })
}

const center = ({ x, y, w, h }: Rect): Point => ({ x: x + w / 2, y: y + h / 2 })

function rim(rect: Rect, horizontal: boolean, offset: number, sign: number, role?: DfdPart["type"]): Point {
  const middle = center(rect)
  const across = horizontal ? rect.h : rect.w
  const reach = role === "process" && offset !== 0 ? Math.sqrt(1 - (offset / (across / 2)) ** 2) : 1
  return horizontal
    ? { x: middle.x + sign * (rect.w / 2) * reach, y: middle.y + offset }
    : { x: middle.x + offset, y: middle.y + sign * (rect.h / 2) * reach }
}

export function drawDfd(
  kit: Kit,
  {
    name,
    parts,
    links,
    width,
    grids,
    spacing,
    reservePorts = false,
    minRows = 1,
    placeable,
    labelAt,
    lit,
    refuse,
  }: {
    readonly name: string
    readonly parts: readonly DfdPart[]
    readonly links: readonly DfdLink[]
    readonly width: number
    readonly grids: readonly Grid[]
    readonly spacing: Spacing
    readonly reservePorts?: boolean
    readonly minRows?: number
    readonly placeable?: DfdPlaceable
    readonly labelAt?: DfdLabelAt
    readonly lit?: (link: DfdLink) => boolean
    readonly refuse: (field: string, note: string) => never
  },
): {
  readonly drawing: LayoutFrame
  readonly nodes: ReadonlyMap<string, Rect>
  readonly flows: ReadonlyMap<string, Flow>
} {
  const roles = new Map(parts.map(({ name, type }) => [name, type]))
  const local = links.filter(({ from, to }) => roles.has(from) && roles.has(to))
  const ports = links.flatMap((link): Ports[] => {
    const incoming = !roles.has(link.from)
    const outgoing = !roles.has(link.to)
    if (!incoming && !outgoing) return []
    if (incoming && outgoing) return refuse("links", `${quote(link.says)} must meet a process in ${name}`)
    return [{ link, incoming, inside: incoming ? link.to : link.from }]
  })
  const { parallelGap, cellW, gapX, gapY, labelInset: inset, stub, names = "body" } = spacing
  const pairs = new Map<string, DfdLink[]>()
  for (const link of local) {
    const key = JSON.stringify([link.from, link.to].sort())
    const shared = pairs.get(key) ?? []
    shared.push(link)
    pairs.set(key, shared)
  }
  const across = new Map<DfdLink, number>()
  for (const [first, second, extra] of pairs.values()) {
    if (first === undefined || second === undefined) continue
    if (extra !== undefined)
      refuse("links", `show at most two payloads between ${quote(first.from)} and ${quote(first.to)} in this view`)
    across.set(first, -parallelGap)
    across.set(second, parallelGap)
  }
  const top = spacing.top + (across.size === 0 ? 0 : parallelGap)
  const cellH = Math.max(
    spacing.minimumCellH,
    ...parts.flatMap(({ name, type, number = "" }) =>
      type === "process"
        ? [Math.ceil(kit.labelSize(`${number}\n**${name}**`, names, cellW * Math.SQRT1_2).h / Math.SQRT1_2)]
        : [],
    ),
  )
  const portBay = reservePorts ? stub : 0
  const gridWidth = ({ columns }: Grid) => columns * cellW + (columns - 1) * gapX
  const options = grids.filter(
    (grid) => gridWidth(grid) + portBay * 2 <= width && grid.columns * grid.rows >= parts.length,
  )
  if (options.length === 0) refuse("box.w", `give ${name} more room or split its parts across slides`)
  const attempt = (grid: Grid) => {
    const arranged = arrange(parts, local, ports, grid, placeable)
    return arranged === undefined ? undefined : { ...grid, ...arranged }
  }
  const arranged = options.map(attempt).find((option) => option !== undefined)
  const drawingGrid =
    arranged ??
    refuse("links", `the links in ${name} cannot fit without crossing. Split the diagram or use fewer flows`)
  const { layout, sides } = drawingGrid
  const span = gridWidth(drawingGrid)
  const left = (width - span) / 2
  const rects = new Map(
    parts.map((part): [string, Rect] => {
      const { column, row } = layout.get(part.name)!
      const w = cellW
      const h = part.type === "process" ? cellH : spacing.entityHeight
      return [
        part.name,
        { x: left + column * (cellW + gapX) + (cellW - w) / 2, y: top + row * (cellH + gapY) + (cellH - h) / 2, w, h },
      ]
    }),
  )
  const usedRows = Math.max(minRows, Math.max(...[...layout.values()].map(({ row }) => row + 1)))
  const height = top + usedRows * cellH + (usedRows - 1) * gapY + (across.size === 0 ? 0 : parallelGap)
  const anchors = new Map<string, LayoutFrame[]>()
  const flows = new Map<string, Flow>()
  const connections = links.flatMap((link) => {
    const { from, to, says } = link
    const name = dfdLinkName(link)
    const side = sides.get(link)
    const start = rects.get(from)
    const end = rects.get(to)
    const port = side === undefined ? undefined : ports.find((port) => port.link === link)
    const inside = port === undefined ? undefined : rects.get(port.inside)
    const boundary =
      inside === undefined
        ? undefined
        : { x: side === "left" ? inside.x - stub : inside.x + inside.w + stub, y: inside.y + inside.h / 2, w: 0, h: 0 }
    const a = start ?? boundary ?? refuse("links", `cannot place the start of ${quote(says)}`)
    const b = end ?? boundary ?? refuse("links", `cannot place the end of ${quote(says)}`)
    const offset = across.get(link) ?? 0
    const startCenter = center(a)
    const endCenter = center(b)
    const horizontal = startCenter.y === endCenter.y
    const forward = horizontal ? startCenter.x < endCenter.x : startCenter.y < endCenter.y
    const sign = forward ? 1 : -1
    const line = {
      from: rim(a, horizontal, offset, sign, roles.get(from)),
      to: rim(b, horizontal, offset, -sign, roles.get(to)),
    }
    const placedLabel = labelAt?.(link, line, rects)
    const middle = placedLabel ?? { x: (line.from.x + line.to.x) / 2, y: (line.from.y + line.to.y) / 2 }
    const maxLabelW = placedLabel?.w ?? spacing.labelWidth
    const labelW = horizontal ? Math.min(maxLabelW, Math.abs(line.from.x - line.to.x) - inset) : maxLabelW
    const size = kit.labelSize(lit?.(link) === true ? `**${says}**` : says, "caption", labelW)
    const labelH = size.h
    if (labelH > spacing.labelHeight) refuse("links", `shorten the payload ${quote(says)} to two short lines`)
    const labelLeft = !horizontal && (offset < 0 || (offset === 0 && middle.x + inset + labelW > width))
    flows.set(name, { ...line, labelLeft })
    const apart = inset + (lit?.(link) === true ? kit.number("{sizing.rows.litWeight}") * 2 : 0)
    const labelRect = horizontal
      ? { x: middle.x - labelW / 2, y: offset > 0 ? middle.y + apart : middle.y - labelH - apart, w: labelW, h: labelH }
      : { x: labelLeft ? middle.x - labelW - apart : middle.x + apart, y: middle.y - labelH / 2, w: labelW, h: labelH }
    const [first, second] = [`${name} start`, `${name} end`]
    const anchor = (id: string, point: Point, owner: string): readonly LayoutFrame[] => {
      const rect = rects.get(owner)
      const local = rect === undefined ? point : { x: point.x - rect.x, y: point.y - rect.y }
      const drawn: LayoutFrame = { type: "frame", name: id, props: placed({ ...local, w: 0, h: 0 }), children: [] }
      if (rect === undefined) return [drawn]
      anchors.set(owner, [...(anchors.get(owner) ?? []), drawn])
      return []
    }
    const directlyAttached = offset === 0
    return [
      ...(directlyAttached && start !== undefined ? [] : anchor(first, line.from, from)),
      ...(directlyAttached && end !== undefined ? [] : anchor(second, line.to, to)),
      litArrow(
        kit.part("arrow", {
          name,
          from: directlyAttached && start !== undefined ? dfdNodeName(from) : first,
          to: directlyAttached && end !== undefined ? dfdNodeName(to) : second,
          direction: direction(line.from, line.to),
          route: "straight",
          ...(lit?.(link) === true ? { emphasis: "emphasised" as const } : {}),
        }),
        lit?.(link) === true,
        kit.number("{sizing.rows.litWeight}"),
      ),
      label(
        kit,
        `Label: ${name}`,
        says,
        labelRect,
        horizontal ? "center" : labelLeft ? "right" : "left",
        horizontal ? (offset > 0 ? "top" : "bottom") : "center",
        lit?.(link) === true,
      ),
    ]
  })
  return {
    drawing: {
      type: "frame",
      name,
      props: { ...placed({ x: 0, y: 0, w: width, h: height }) },
      children: [
        ...parts.map((part) => {
          const node = drawNode(kit, part, rects.get(part.name)!, names, refuse)
          return { ...node, children: [...node.children, ...(anchors.get(part.name) ?? [])] }
        }),
        ...connections,
      ],
    },
    nodes: rects,
    flows,
  }
}

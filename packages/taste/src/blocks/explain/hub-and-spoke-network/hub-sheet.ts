import type { Kit } from "../../../parts/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import type { Channel, KeyFor, Refuse, ZoneLink, ZonePart } from "../../../families/zones/index.js"
import { drawSheet, lineHeight, type Sheet, type SheetGroup, stackHeight, wordsWidth } from "./hub-sheet-paint.js"
import { sheetRoutes, type Spot } from "./hub-sheet-routes.js"
import {
  type Band,
  columnsOf,
  crosses,
  flatten,
  hubOf,
  inside,
  type Member,
  rowsOf,
  technologyOf,
  type Zoned,
} from "./hub-sheet-grid.js"

const shownName = ({ name, text = "" }: ZonePart) => (text.trim() === "" ? name : text)

export type PosterOptions = {
  readonly faded?: readonly string[]
  readonly working?: boolean
  readonly headed?: boolean
  readonly numbered?: readonly ZoneLink[]
}

type Place = "below" | "above" | "left" | "right"
export function posterLayout(
  {
    members,
    parts,
    bands = [],
    links,
    path,
    keyFor,
    shaded = [],
    frame,
    faded = [],
    working = false,
    headed: allHeaded = false,
    numbered: given,
    emphasise = false,
    refuse,
  }: PosterOptions & {
    readonly shaded?: readonly string[]
    readonly frame?: string
    readonly members: readonly Member[]
    readonly bands?: readonly Band[]
    readonly within?: ReadonlyMap<string, string>
    readonly emphasise?: boolean
    readonly spread?: boolean
    readonly cards?: string
    readonly parts: readonly ZonePart[]
    readonly links: readonly ZoneLink[]
    readonly path: readonly string[]
    readonly keyFor: KeyFor
    readonly refuse: Refuse
  },
  kit: Kit,
): { readonly child: LayoutFrame; readonly lanes: ReadonlyMap<string, readonly Channel[]> } {
  const W = kit.number("{sizing.zonePoster.w}")
  const H = kit.number("{sizing.zonePoster.h}")
  const pad = kit.number("{space.300}")
  const tall = lineHeight(kit)
  const flat = flatten(members)
  const everything = (zone: Zoned) => parts.every((part) => zone.layers.includes(part.layer.trim()))
  const outer = flat.zones.findLast(everything)
  const { layers, columns } = columnsOf(flat.layers, parts, links)
  const firstOf = (at: number) => layers.indexOf(layers[at]!) === at
  const zones = flat.zones.filter((zone) => zone !== outer)
  const ruled = frame !== undefined && outer !== undefined ? `${outer.name}, ${frame}` : (frame ?? outer?.name)
  const offline = new Set([...shaded, ...faded])
  const hops = path.slice(1).flatMap((to, at) => links.filter((link) => link.from === path[at] && link.to === to))
  const numbered = given ?? (emphasise ? [] : hops)
  const lit = new Set(
    working
      ? parts.map(({ name }) => name).filter((name) => !offline.has(name))
      : numbered.length > 0
        ? numbered.flatMap(({ from, to }) => [from.trim(), to.trim()])
        : path.length < 2
          ? []
          : path,
  )
  const { rows, count } = rowsOf(columns, bands, lit)
  const columnOf = new Map(columns.flatMap((column, at) => column.map((part) => [part.name, at] as const)))
  const hub = hubOf(parts, links, columnOf)
  const named = new Set([
    ...parts.map(({ name }) => name.trim()),
    ...bands.map(({ name }) => name),
    ...zones.map(({ name }) => name),
  ])
  const groupSets: {
    readonly key: string
    readonly label: string
    readonly field: boolean
    readonly names: ReadonlySet<string>
  }[] = [
    ...zones.map(({ name, layers: inside }) => ({
      key: keyFor(name),
      label: name,
      field: false,
      names: new Set(parts.filter((part) => inside.includes(part.layer.trim())).map(({ name: each }) => each)),
    })),
    ...bands.map(({ name, low, high }) => ({
      key: keyFor(name),
      label: name,
      field: high > low,
      names: new Set(parts.filter((part) => part.zone?.trim() === name).map(({ name: each }) => each)),
    })),
  ].filter(({ names }) => names.size > 0)
  const single = (key: string) => zones.find((zone) => keyFor(zone.name) === key)?.layers.length === 1
  const headed = groupSets.filter(
    (group) =>
      !group.field &&
      (allHeaded ||
        groupSets.some((other) => other.field && crosses(group.names, other.names)) ||
        (single(group.key) && groupSets.some((other) => !other.field && inside(group.names, other.names)))),
  )
  const drawnSets = groupSets.filter((group) => !headed.includes(group))
  const depth = (name: string) => drawnSets.filter((group) => !group.field && group.names.has(name)).length
  const deepest = Math.max(0, ...parts.map(({ name }) => depth(name)))
  const sharedOf = (at: number) => {
    const values = new Set(columns[at]!.map(technologyOf).filter((value) => value !== ""))
    return values.size === 1 ? [...values][0]! : ""
  }
  const slack = kit.number("{sizing.zoneService.slack}")
  const weights = columns.map((column) => (column.some((part) => hub(part)) ? slack ** 2 : 1))
  const unit = W / weights.reduce((sum, each) => sum + each, 0)
  const widths = weights.map((weight) => weight * unit)
  const startOf = (column: number) => widths.slice(0, column).reduce((sum, each) => sum + each, 0)
  const widthOf = (column: number) => widths[column] ?? 0
  const middleOf = (column: number) => startOf(column) + widthOf(column) / 2
  const colOf = (part: ZonePart) => widthOf(columnOf.get(part.name) ?? 0)
  const frameW = ruled === undefined ? 0 : wordsWidth(kit, [ruled], true)
  const spanOf = (names: ReadonlySet<string>) => {
    const held = [...names].map((name) => columnOf.get(name) ?? 0)
    return [Math.min(...held), Math.max(...held)] as const
  }
  const covered = new Set(headed.flatMap(({ names }) => [...names].map((name) => columnOf.get(name) ?? 0)))
  const headingsOf = (technology: boolean) => [
    ...headed.map(({ key, label, names }) => {
      const [low, high] = spanOf(names)
      const level = headed.filter((other) => inside(names, other.names)).length
      return {
        key,
        text: label,
        level,
        x: Math.round(startOf(low) + pad),
        w: Math.floor(startOf(high) + widthOf(high) - startOf(low) - 2 * pad),
      }
    }),
    ...layers.flatMap((layer, at) => {
      if (!firstOf(at)) return []
      const x = Math.round(startOf(at) + pad)
      const shared = technology ? "" : sharedOf(at)
      const text = named.has(layer) ? shared : shared === "" ? layer : `${layer}: ${shared}`
      return text === "" || covered.has(at)
        ? []
        : [{ key: keyFor(layer), text, level: 0, x, w: Math.floor(widthOf(at) - 2 * pad) }]
    }),
  ]
  const stacked = ruled !== undefined && headed.some(({ names }) => startOf(spanOf(names)[0]) + pad < frameW + pad)
  const clear = (list: ReturnType<typeof headingsOf>) =>
    stacked || ruled === undefined || list.every(({ x }) => x >= frameW + pad)
      ? list
      : list.filter(({ key }) => headed.some((group) => group.key === key))
  const headings = clear(headingsOf(false))
  const levels = 1 + Math.max(0, ...headings.map(({ level }) => level))
  const lineOf = (level: number) => (stacked ? tall + pad : 0) + level * (tall + kit.number("{space.100}"))
  const top = ruled !== undefined || headings.length > 0 ? lineOf(levels - 1) + tall + pad : 0
  const rowGap = deepest > 0 ? tall / 2 + kit.number("{space.100}") : kit.number("{space.200}")
  const words = (part: ZonePart, width: number, technology: boolean) => ({
    name: shownName(part).trim(),
    role: part.does.trim(),
    technology: technology || sharedOf(columnOf.get(part.name) ?? 0) === "" ? technologyOf(part) : "",
    icon: part.icon?.trim() ?? "",
    width,
  })
  const natural = (part: ZonePart) =>
    Math.max(
      Math.ceil(kit.labelSize(`**${shownName(part).trim()}**`, "body").w * kit.number("{sizing.zoneService.slack}")),
      wordsWidth(kit, [part.does.trim(), technologyOf(part)]),
    )
  const room = (part: ZonePart) => Math.min(natural(part), Math.floor(colOf(part) - 2 * pad * (depth(part.name) + 1)))
  const big = (side: number) => side + kit.number("{space.400}")
  const sideOf = (part: ZonePart, side: number) => (hub(part) ? big(side) : side)
  const near = kit.number("{space.200}")
  const gap = kit.number("{space.100}")
  const columnsLinked = (part: ZonePart) =>
    links.flatMap(({ from, to }) =>
      from === part.name ? [{ other: to, out: true }] : to === part.name ? [{ other: from, out: false }] : [],
    )
  const placeOf = (part: ZonePart, beside: boolean): Place => {
    const column = columnOf.get(part.name)!
    const linked = columnsLinked(part).map(({ other }) => ({ column: columnOf.get(other), row: rows.get(other) }))
    const row = rows.get(part.name)!
    const upright = linked.filter((each) => each.column === column)
    const across = linked.filter((each) => each.column !== column)
    const downward = upright.some((each) => (each.row ?? row) > row)
    const upward = upright.some((each) => (each.row ?? row) < row)
    if (beside && !downward && !upward && across.length > 0) {
      if (across.every((each) => (each.column ?? column) > column)) return "left"
      if (across.every((each) => (each.column ?? column) < column)) return "right"
    }
    if (beside && across.length === 0 && upright.length > 0) return "right"
    return downward && !upward ? "above" : "below"
  }
  const besideRoom = (part: ZonePart, side: number) =>
    Math.min(natural(part), Math.floor(colOf(part) - sideOf(part, side) - near - 2 * pad * (depth(part.name) + 2)))
  const stackOf = (part: ZonePart, side: number, technology: boolean, beside = false) => {
    const own = sideOf(part, side)
    const at = placeOf(part, beside)
    const alone =
      (at === "left" || at === "right") &&
      columnsLinked(part).every(({ other }) => columnOf.get(other) === columnOf.get(part.name))
    const width = alone
      ? Math.min(natural(part), Math.floor(colOf(part) / 2 - own / 2 - near - pad * (depth(part.name) + 1)))
      : at === "left" || at === "right"
        ? besideRoom(part, side)
        : room(part)
    const text = stackHeight(kit, words(part, width, technology), own, width) - own - gap
    const up = at === "above" ? text + gap + own / 2 : at === "below" ? own / 2 : Math.max(own, text) / 2
    const down = at === "below" ? text + gap + own / 2 : at === "above" ? own / 2 : Math.max(own, text) / 2
    return { own, text, width, at, up, down, alone }
  }
  const [large, small, least] = [kit.number("{space.1400}"), kit.number("{space.1200}"), kit.number("{space.900}")]
  const choices = [
    [large, true, false],
    [small, true, false],
    [large, true, true],
    [large, false, false],
    [small, true, true],
    [small, false, false],
    [large, false, true],
    [small, false, true],
    [least, true, false],
    [least, false, false],
    [least, true, true],
    [least, false, true],
  ] as const
  const fieldTop = tall + kit.number("{space.150}")
  const fieldBottom = kit.number("{space.100}")
  const rowsIn = (names: ReadonlySet<string>) => [...names].map((name) => rows.get(name) ?? 0)
  const ringsOf = (name: string) => {
    const row = rows.get(name) ?? 0
    const holding = drawnSets.filter((group) => group.names.has(name))
    const topped = holding.filter((group) => !group.field && Math.min(...rowsIn(group.names)) === row).length
    const bottomed = holding.filter((group) => !group.field && Math.max(...rowsIn(group.names)) === row).length
    const fielded = holding.some((group) => group.field)
    return {
      over: (topped > 0 ? tall / 2 + pad + (topped - 1) * (tall + near) : 0) + (fielded ? fieldTop : 0),
      under: bottomed * pad + (fielded ? fieldBottom : 0),
    }
  }
  const sized = (choice: (typeof choices)[number]) => {
    const [side, technology, beside] = choice
    const whole = Array.from({ length: count }, (_, row) => {
      const inRow = parts.filter((part) => rows.get(part.name) === row)
      const up = Math.max(
        side / 2,
        ...inRow.map((part) => stackOf(part, side, technology, beside).up + ringsOf(part.name).over),
      )
      const down = Math.max(
        side / 2,
        ...inRow.map((part) => stackOf(part, side, technology, beside).down + ringsOf(part.name).under),
      )
      return { up, down }
    })
    const loose = parts.filter((part) => !Number.isInteger(rows.get(part.name) ?? 0))
    const rest = Math.max(
      0,
      ...loose.map((part) => {
        const { up, down } = stackOf(part, side, technology, beside)
        return up + down + rowGap - side
      }),
    )
    const heights = whole.map(({ up, down }) => up + down + rowGap)
    const total = heights.reduce((sum, each) => sum + each, 0)
    return { whole, heights, total: Math.max(total, rest), choice }
  }
  const room0 = H - top
  const chosen = choices.map(sized).find(({ total }) => total <= room0)
  if (chosen === undefined)
    refuse(
      "elements",
      `these zones need ${String(Math.ceil(Math.min(...choices.map((choice) => sized(choice).total)) + top))} px of height and the poster has ${String(Math.floor(H))}`,
    )
  const { whole, heights, choice } = chosen!
  const [tileSide, technology, beside] = choice
  const spare = (room0 - chosen!.total) / count
  const starts = heights.map((_, row) => top + heights.slice(0, row).reduce((sum, each) => sum + each + spare, 0))
  const rowTop = (row: number) => starts[row]!
  const rowHeight = (row: number) => heights[row]! + spare
  const centerAt = (row: number) => rowTop(row) + rowGap / 2 + spare / 2 + whole[row]!.up
  const centerOf = (row: number) => {
    const low = Math.floor(row)
    const high = Math.ceil(row)
    return low === high ? centerAt(row) : centerAt(low) + (centerAt(high) - centerAt(low)) * (row - low)
  }
  const spots = new Map<string, Spot>()
  const tiles = parts.map((part) => {
    const column = columnOf.get(part.name) ?? 0
    const { own, text, width, at, alone } = stackOf(part, tileSide, technology, beside)
    const sideways = (at === "left" || at === "right") && !alone
    const inset = pad * (depth(part.name) + 1)
    const x = Math.round(
      !sideways
        ? middleOf(column)
        : at === "left"
          ? startOf(column) + inset + width + near + own / 2
          : startOf(column) + widthOf(column) - inset - width - near - own / 2,
    )
    const center = centerOf(rows.get(part.name) ?? 0)
    const y = Math.round(center - own / 2)
    const key = keyFor(part.name)
    const wordsBox =
      at === "below"
        ? { x: x - width / 2, y: y + own, w: width, h: text + gap }
        : at === "above"
          ? { x: x - width / 2, y: y - gap - text, w: width, h: text + gap }
          : {
              x: at === "left" ? x - own / 2 - near - width : x + own / 2 + near,
              y: Math.round(center - text / 2),
              w: width,
              h: text,
            }
    spots.set(part.name, {
      key,
      x,
      y,
      side: own,
      width,
      stack: own + text + gap,
      column,
      row: rows.get(part.name) ?? 0,
      words: wordsBox,
    })
    return {
      key,
      ...words(part, width, technology),
      state: lit.has(part.name)
        ? ("path" as const)
        : offline.has(part.name)
          ? ("offline" as const)
          : ("plain" as const),
      x,
      y,
      side: own,
      ...(at === "below" ? {} : { beside: { at, top: wordsBox.y } }),
    }
  })
  const extent = (names: ReadonlySet<string>) => {
    const placed = [...names].map((name) => spots.get(name)!)
    const left = Math.min(...placed.flatMap(({ x, side: own, words: box }) => [x - own / 2, box.x]))
    const right = Math.max(...placed.flatMap(({ x, side: own, words: box }) => [x + own / 2, box.x + box.w]))
    const high = Math.min(...placed.flatMap(({ y, words: box }) => [y, box.y]))
    const low = Math.max(...placed.flatMap(({ y, side: own, words: box }) => [y + own, box.y + box.h]))
    return { left, right, high, low }
  }
  const boxes = new Map<string, { readonly x: number; readonly y: number; readonly w: number; readonly h: number }>()
  const boxOf = (key: string): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } => {
    const known = boxes.get(key)
    if (known !== undefined) return known
    const group = drawnSets.find((each) => each.key === key)!
    const children = drawnSets.filter((each) => !each.field && each !== group && inside(each.names, group.names))
    const maximal = children.filter(
      (child) => !children.some((other) => other !== child && inside(child.names, other.names)),
    )
    const covered = new Set(maximal.flatMap((child) => [...child.names]))
    const rects = [
      ...[...group.names]
        .filter((name) => !covered.has(name))
        .map((name) => {
          const { left, right, high, low } = extent(new Set([name]))
          return { l: left - pad, r: right + pad, t: high - pad, b: low + pad }
        }),
      ...maximal.map((child) => {
        const inner = boxOf(child.key)
        return { l: inner.x - pad, r: inner.x + inner.w + pad, t: inner.y - tall - near, b: inner.y + inner.h + pad }
      }),
    ]
    const box = {
      x: Math.min(...rects.map(({ l }) => l)),
      y: Math.min(...rects.map(({ t }) => t)),
      w: Math.max(...rects.map(({ r }) => r)) - Math.min(...rects.map(({ l }) => l)),
      h: Math.max(...rects.map(({ b }) => b)) - Math.min(...rects.map(({ t }) => t)),
    }
    boxes.set(key, box)
    return box
  }
  const groups: SheetGroup[] = drawnSets.map(({ key, label, field, names }) => {
    const { left } = extent(names)
    const members = [...names]
    const allDown = members.every((name) => offline.has(name))
    const shining = members.some((name) => lit.has(name))
    const mark = allDown ? ("cross" as const) : shining && field ? ("check" as const) : undefined
    const ink = allDown ? ("text2" as const) : shining && field ? ("accent1" as const) : ("text2" as const)
    if (field) {
      const columnsIn = members.map((name) => spots.get(name)!.column)
      const row = spots.get(members[0]!)!.row
      const x = Math.round(left - pad)
      return {
        key,
        members: members.map((name) => spots.get(name)!.key),
        label,
        look: "field" as const,
        box: {
          x,
          y: rowTop(row) + rowGap / 2,
          w: startOf(Math.max(...columnsIn)) + widthOf(Math.max(...columnsIn)) - pad - x,
          h: rowHeight(row) - rowGap,
        },
        ...(mark === undefined ? {} : { mark }),
        ink,
      }
    }
    const { x, y, w, h } = boxOf(key)
    return {
      key,
      members: members.map((name) => spots.get(name)!.key),
      label,
      look: "outline" as const,
      box: { x, y, w, h },
      ink,
    }
  })
  const notes = [
    ...(ruled === undefined
      ? []
      : [
          {
            key: keyFor(ruled),
            text: ruled,
            box: { x: 0, y: 0, w: frameW, h: tall },
            size: kit.number("{size.24}"),
            bold: true,
          },
        ]),
    ...clear(headingsOf(technology)).map(({ key, text, level, x, w }) => ({
      key,
      text,
      box: { x, y: lineOf(level), w, h: tall },
      size: kit.number("{size.24}"),
      bold: true,
      ink: "text2" as const,
      align: "center" as const,
    })),
  ]
  const sheet: Sheet = {
    kind: "sheet",
    w: W,
    h: H,
    tiles,
    groups,
    notes,
    rules: ruled === undefined ? [] : [{ x: 0, y: tall + kit.number("{space.100}"), w: W, h: 0 }],
    routes: sheetRoutes(kit, {
      links,
      spots,
      lit: working
        ? links.flatMap(({ from, to }) => [`${from.trim()}\n${to.trim()}`])
        : (numbered.length > 0 ? numbered : hops).map(({ from, to }) => `${from.trim()}\n${to.trim()}`),
      numbers: numbered.map(({ from, to }) => `${from.trim()}\n${to.trim()}`),
      offline,
      groups,
    }),
  }
  return { child: drawSheet(kit, "Architecture poster", sheet), lanes: new Map() }
}

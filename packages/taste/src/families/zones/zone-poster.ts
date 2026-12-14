import type { Kit } from "../../parts/index.js"
import type { LayoutFrame } from "../../tree/index.js"
import type { Channel } from "./zone-links.js"
import { cardPosterLayout, type PosterOptions } from "./poster-cards.js"

export type { PosterOptions }
import type { ZonePart } from "./zone-layout.js"
import { shownName } from "./zone-node-cards.js"
import {
  drawSheet,
  lineHeight,
  type PosterForm,
  type Sheet,
  type SheetGroup,
  stackHeight,
  wordsWidth,
} from "./zone-poster-bands.js"
import { sheetRoutes, type Spot } from "./poster-segments.js"
import {
  bannerOf,
  columnsOf,
  sharedTechnology,
  crosses,
  flatten,
  hubOf,
  inside,
  outerOf,
  rowsOf,
  type SheetInput,
  technologyOf,
  tileChoices,
} from "./poster-grid.js"

type Place = "below" | "above" | "left" | "right"
type Given = Parameters<typeof cardPosterLayout>[0] & PosterOptions

export function posterLayout(given: Given, kit: Kit): ReturnType<typeof cardPosterLayout> {
  return given.sheet === true ? sheetLayout(given, kit) : cardPosterLayout(given, kit)
}

function sheetLayout(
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
    banner,
    numbered: given,
    emphasise = false,
    refuse,
  }: PosterOptions & SheetInput,
  kit: Kit,
): { readonly child: LayoutFrame; readonly lanes: ReadonlyMap<string, readonly Channel[]> } {
  const W = kit.number("{sizing.zonePoster.w}")
  const H = kit.number("{sizing.zonePoster.h}")
  const pad = kit.number("{space.300}")
  const tall = lineHeight(kit)
  const flat = flatten(members)
  const outer = outerOf(flat.zones, parts)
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
  const headed = groupSets.filter(
    (group) =>
      !group.field && (allHeaded || groupSets.some((other) => other.field && crosses(group.names, other.names))),
  )
  const drawnSets = groupSets.filter((group) => !headed.includes(group))
  const depth = (name: string) => drawnSets.filter((group) => !group.field && group.names.has(name)).length
  const deepest = Math.max(0, ...parts.map(({ name }) => depth(name)))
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
      const shared = technology ? "" : sharedTechnology(columns[at]!)
      const text = named.has(layer) ? shared : shared === "" ? layer : `${layer}: ${shared}`
      return text === "" || covered.has(at)
        ? []
        : [{ key: keyFor(layer), text, level: 0, x, w: Math.floor(widthOf(at) - 2 * pad) }]
    }),
  ]
  const stacked = ruled !== undefined && headed.some(({ names }) => startOf(spanOf(names)[0]) + pad < frameW + pad)
  const clear = (list: ReturnType<typeof headingsOf>) =>
    stacked || ruled === undefined
      ? list
      : list.filter(({ x }) => x >= frameW + pad).length * 2 > list.length
        ? list.filter(({ x }) => x >= frameW + pad)
        : list.filter(({ key }) => headed.some((group) => group.key === key))
  const headings = clear(headingsOf(false))
  const levels = 1 + Math.max(0, ...headings.map(({ level }) => level))
  const lineOf = (level: number) => (stacked ? tall + pad : 0) + level * (tall + kit.number("{space.100}"))
  const headTop = ruled !== undefined || headings.length > 0 ? lineOf(levels - 1) + tall + pad : 0
  const bannerBox =
    banner === undefined ? undefined : { x: 0, y: headTop, w: W, h: tall + 2 * kit.number("{space.150}") }
  const top = bannerBox === undefined ? headTop : bannerBox.y + bannerBox.h + pad
  const gaps =
    deepest > 0 ? [tall / 2 + kit.number("{space.100}")] : [kit.number("{space.300}"), kit.number("{space.200}")]
  const words = (part: ZonePart, width: number, technology: boolean) => ({
    name: shownName(part).trim(),
    role: part.does.trim(),
    technology:
      technology ||
      covered.has(columnOf.get(part.name) ?? 0) ||
      sharedTechnology(columns[columnOf.get(part.name) ?? 0]!) === ""
        ? technologyOf(part)
        : "",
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
  const stackOf = (part: ZonePart, side: number, technology: boolean, beside = false, form: PosterForm = "poster") => {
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
    const text = stackHeight(kit, words(part, width, technology), own, width, form) - own - gap
    const up = at === "above" ? text + gap + own / 2 : at === "below" ? own / 2 : Math.max(own, text) / 2
    const down = at === "below" ? text + gap + own / 2 : at === "above" ? own / 2 : Math.max(own, text) / 2
    return { own, text, width, at, up, down, alone }
  }
  const [large, small, least] = [kit.number("{space.1400}"), kit.number("{space.1200}"), kit.number("{space.900}")]
  const plain = tileChoices(large, small, least)
  const formed = (form: PosterForm, smallest: boolean) =>
    plain
      .filter(([side]) => (side === least) === smallest)
      .map(([side, shown, beside]) => [side, shown, beside, form] as const)
  const tiers = [formed("poster", false), formed("poster", true), formed("compact", false), formed("compact", true)]
  const choices = tiers.flat()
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
  const sized = (choice: (typeof choices)[number], rowGap: number) => {
    const [side, technology, beside, form] = choice
    const whole = Array.from({ length: count }, (_, row) => {
      const inRow = parts.filter((part) => rows.get(part.name) === row)
      const up = Math.max(
        side / 2,
        ...inRow.map((part) => stackOf(part, side, technology, beside, form).up + ringsOf(part.name).over),
      )
      const down = Math.max(
        side / 2,
        ...inRow.map((part) => stackOf(part, side, technology, beside, form).down + ringsOf(part.name).under),
      )
      return { up, down }
    })
    const loose = parts.filter((part) => !Number.isInteger(rows.get(part.name) ?? 0))
    const rest = Math.max(
      0,
      ...loose.map((part) => {
        const { up, down } = stackOf(part, side, technology, beside, form)
        return up + down + rowGap - side
      }),
    )
    const heights = whole.map(({ up, down }) => up + down + rowGap)
    const total = heights.reduce((sum, each) => sum + each, 0)
    return { whole, heights, total: Math.max(total, rest), choice }
  }
  const room0 = H - top
  const tightest = gaps.at(-1)!
  const fitting = (tier: typeof choices, gap: number) => {
    const fit = tier.map((choice) => sized(choice, gap)).find(({ total }) => total <= room0)
    return fit === undefined ? undefined : { ...fit, gap }
  }
  const chosen = tiers.reduce<ReturnType<typeof fitting>>(
    (found, tier) =>
      found ?? gaps.reduce<ReturnType<typeof fitting>>((held, gap) => held ?? fitting(tier, gap), undefined),
    undefined,
  )
  if (chosen === undefined)
    refuse(
      "elements",
      `these zones need ${String(Math.ceil(Math.min(...choices.map((choice) => sized(choice, tightest).total)) + top))} px of height and the poster has ${String(Math.floor(H))}`,
    )
  const { whole, heights, choice, gap: rowGap } = chosen!
  const [tileSide, technology, beside, form] = choice
  const spare = (room0 - chosen!.total) / count
  const starts = heights.map((_, row) => top + heights.slice(0, row).reduce((sum, each) => sum + each + spare, 0))
  const rowTop = (row: number) => starts[row]!
  const rowHeight = (row: number) => heights[row]! + spare
  const fieldGap = Math.min(rowGap + spare, Math.max(rowGap, kit.number("{space.400}")))
  const centerAt = (row: number) => rowTop(row) + rowGap / 2 + spare / 2 + whole[row]!.up
  const centerOf = (row: number) => {
    const low = Math.floor(row)
    const high = Math.ceil(row)
    return low === high ? centerAt(row) : centerAt(low) + (centerAt(high) - centerAt(low)) * (row - low)
  }
  const spots = new Map<string, Spot>()
  const tiles = parts.map((part) => {
    const column = columnOf.get(part.name) ?? 0
    const { own, text, width, at, alone } = stackOf(part, tileSide, technology, beside, form)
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
      form,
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
    const failing = drawnSets.some((group) => group.field && [...group.names].every((name) => offline.has(name)))
    const mark = allDown ? ("cross" as const) : field && failing ? ("check" as const) : undefined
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
          y: rowTop(row) + fieldGap / 2,
          w: startOf(Math.max(...columnsIn)) + widthOf(Math.max(...columnsIn)) - pad - x,
          h: rowHeight(row) - fieldGap,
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
  const bannerGroups = bannerOf(banner, bannerBox)
  const notes = [
    ...(ruled === undefined
      ? []
      : [
          {
            key: keyFor(frame ?? ruled),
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
    groups: [...bannerGroups, ...groups],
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

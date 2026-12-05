import type { Child, LayoutFrame, Place } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { level, stacked, stageTurns, turnLinks } from "./stage-turns.js"
import { keysFor, layersOf, type ZonePart } from "./zone-layout.js"
import {
  type Cell,
  drawWire,
  forwardWires,
  gutterLanes,
  labelIn,
  type Link,
  type Refuse,
  returnWires,
  spread,
} from "./stage-wires.js"
import type { Channel, ZoneLink } from "./zone-links.js"

export { labelIn } from "./stage-wires.js"

type CardStyle = {
  readonly tone?: "quiet" | "plain" | "light"
  readonly outline?: "solid" | "dashed"
  readonly emphasis?: "default" | "emphasised"
}

export type StageLayoutInput = {
  readonly parts: readonly ZonePart[]
  readonly links: readonly ZoneLink[]
  readonly refuse: Refuse
  readonly width?: number
  readonly limits?: Parameters<typeof layersOf>[1]
  readonly cardStyle?: (part: ZonePart) => CardStyle
  readonly gutterLimit?: number
  readonly cardFloor?: number
  readonly notes?: ReadonlyMap<string, string>
  readonly icons?: ReadonlyMap<string, string>
  readonly labelLines?: number
  readonly inset?: number
  readonly laneStep?: number
  readonly endLabels?: boolean
  readonly turns?: boolean
}

type Box = ReturnType<typeof place>["box"]

export type StageLayout = {
  readonly child: LayoutFrame & { readonly props: { readonly box: Box } }
  readonly lanes: ReadonlyMap<string, readonly Channel[]>
  readonly cards: ReadonlyMap<string, Box>
  readonly titles: readonly Box[]
}

const fixed = { w: "fixed", h: "fixed" } satisfies Place["sizing"]

function place(x: number, y: number, w: number, h: number) {
  return { box: { x, y, w, h, rotation: 0, flipH: false, flipV: false }, sizing: fixed, absolute: true }
}

export function stageGrid(
  {
    parts: source,
    links,
    refuse,
    limits = { most: source.length, across: source.length },
    returnsAnywhere = false,
    frameEnds = false,
    turns = false,
  }: Pick<StageLayoutInput, "parts" | "links" | "refuse" | "limits" | "turns"> & {
    readonly returnsAnywhere?: boolean
    readonly frameEnds?: boolean
  },
  kit: Kit,
) {
  const parts = kit.number("{sizing.stageLayout.icons}") === 0 ? source.map((part) => ({ ...part, icon: "" })) : source
  const stages = layersOf(parts, limits, refuse)
  const rows = [...new Set(parts.map(({ lane }) => lane?.trim() ?? ""))]
  const namedRows = rows.some((row) => row !== "")
  const rowNames = rows.map((row) => row || "Unassigned")
  const keyFor = keysFor(parts, stages)
  const cells = stages.map((stage, column) =>
    rows.map((row, lane) =>
      parts
        .filter((part) => part.layer.trim() === stage && (part.lane?.trim() ?? "") === row)
        .map((part, slot): Cell => ({ stage: column, row: lane, slot, part })),
    ),
  )
  const frames = stages.map((stage, column): Cell => ({
    stage: column,
    row: rows.length - 1,
    slot: Number.POSITIVE_INFINITY,
    part: { name: stage, layer: stage, type: "", technology: "", does: "" },
    frame: true,
  }))
  const byName = new Map([
    ...cells.flat(2).map((cell) => [cell.part.name.trim(), cell] as const),
    ...(frameEnds ? frames.map((cell) => [cell.part.name, cell] as const) : []),
  ])
  const cellOf = (name: string) =>
    byName.get(name.trim()) ?? refuse("links", `${name} is no part: add it to elements, or fix its spelling`)
  const joined = new Set<string>()
  const edges = links.map(({ from: source, to: target, says = "", over }): Link => {
    const from = cellOf(source)
    const to = cellOf(target)
    const name = `${keyFor(source)} to ${keyFor(target)}`
    if (joined.has(name)) refuse("links", `${name} is linked twice: say both in one label`)
    joined.add(name)
    const turn = turns && stacked(cells[from.stage]!.flat(), from, to)
    if ((to.stage === from.stage && !turn) || to.stage > from.stage + 1)
      refuse("links", `${name} must join neighbouring stages: move a part or connect through the intervening stage`)
    if (to.stage < from.stage && !returnsAnywhere && !(turns && level(from, to)))
      for (const { stage, row, slot, part } of [from, to].filter((cell) => cell.frame !== true)) {
        const column = cells[stage]!
        if (slot < column[row]!.length - 1 || column.slice(row + 1).some((cell) => cell.length > 0))
          refuse("links", `${name}: move ${part.name} to the bottom of its stage so the return clears the cards`)
      }
    if (says.trim().split(/\s+/).length < 2)
      refuse("links", `${name}: use two words or more in says to name what moves or changes, such as "Reads sales"`)
    if (over.trim() === "") refuse("links", `${name}: use over to name how it travels, such as S3 or SQL`)
    return { name, from, to, says: says.trim(), over: over.trim() }
  })
  return { parts, stages, rows, namedRows, rowNames, keyFor, cells, edges }
}

export function cardHeightOf(parts: readonly ZonePart[], cardWidth: number, least: number, kit: Kit) {
  const cardInset = kit.number("{part.node.inset.compact}")
  return Math.ceil(
    Math.max(
      least,
      ...parts.map(({ name, type, technology, does, icon }) => {
        const detail = [type, technology].filter(Boolean).join(": ")
        const caption = [`**${name.trim()}**`, detail === "" ? "" : `[${detail}]`, does].filter(Boolean).join("\n")
        const iconHeight = icon ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0
        return kit.labelSize(caption, "caption", cardWidth - 2 * cardInset).h + 2 * cardInset + iconHeight
      }),
    ),
  )
}

export function stageCard(
  { part }: Cell,
  keyFor: (name: string) => string,
  cardStyle: (part: ZonePart) => CardStyle,
  { x, y, w, h }: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  kit: Kit,
) {
  const { name, type, technology, does, icon } = part
  return kit.part(
    "node",
    {
      name: keyFor(name),
      text: name,
      type,
      technology,
      does,
      icon: icon ?? "",
      size: "detail",
      inset: "compact",
      align: "center",
      ...cardStyle(part),
    },
    {
      ...place(x, y, w, h),
      sizing: { ...fixed, minH: h, maxH: h },
    },
  )
}

export function stageColumn(
  title: string,
  { x, w, h }: { readonly x: number; readonly w: number; readonly h: number },
  contentY: number,
  cards: readonly Child[],
  kit: Kit,
  icon = "",
) {
  const ownInset = kit.number("{part.boundary.zone.inset}")
  return kit.part(
    "boundary",
    { name: title, outline: "zone", ...(icon === "" ? {} : { icon }) },
    {
      ...place(x, 0, w, h),
      children: [
        {
          type: "frame",
          name: `${title} column`,
          props: {
            ...place(0, 0, w - 2 * ownInset, h - contentY - ownInset),
            absolute: false,
            layout: { mode: "none" },
          },
          children: cards,
        },
      ],
    },
  )
}

export function stageLayout(
  {
    parts: source,
    links,
    refuse,
    width: available,
    limits = { most: source.length, across: source.length },
    cardStyle = () => ({}),
    notes = new Map(),
    icons = new Map(),
    turns = false,
    ...sizes
  }: StageLayoutInput,
  kit: Kit,
): StageLayout {
  const {
    gutterLimit = kit.number("{sizing.stageLayout.gutter.max}"),
    cardFloor = kit.number("{sizing.serviceCard.w}"),
    labelLines = kit.number("{sizing.stageLayout.labelLines}"),
    inset = kit.number("{sizing.stageLayout.inset}"),
    laneStep = kit.number("{sizing.stageLayout.laneStep}"),
    endLabels = false,
  } = sizes
  const labelRun = kit.number("{sizing.stageLayout.labelRun}")
  const width = available ?? kit.number("{layout.region.body.w}")
  const headIcon = (stage: string) =>
    kit.number("{sizing.stageLayout.icons}") === 0 ? "" : (icons.get(stage)?.trim() ?? "")
  const { parts, stages, rows, namedRows, rowNames, keyFor, cells, edges } = stageGrid(
    { parts: source, links, refuse, limits, frameEnds: true, turns },
    kit,
  )
  const { gutters, loops, drops } = stageTurns(edges, stages.length, turns)
  const ownInset = kit.number("{part.boundary.zone.inset}")
  const extra = inset - ownInset
  const gap = kit.number("{sizing.stageLayout.rowGap}")
  const gutterFloor = kit.number("{sizing.stageLayout.gutter}")
  const clearance = kit.number("{sizing.stageLayout.labelClearance}")
  const growth = kit.number("{sizing.stageLayout.growth}")
  const rowHeading = namedRows
    ? Math.ceil(Math.max(...rowNames.map((name) => kit.labelSize(name, "label").w))) + gap
    : 0
  const headings = stages.map((stage) =>
    Math.ceil(Math.max(kit.number("{part.boundary.zone.icon}"), kit.labelSize(keyFor(stage), "label").h)),
  )
  const fixedWidth = rowHeading + stages.length * 2 * inset
  const gutterRoom = width - fixedWidth - stages.length * cardFloor
  const maxGutter = Math.min(gutterLimit, gutterRoom - (gutters.length - 1) * gutterFloor)
  const shorten = (link: Link, room: number) =>
    refuse(
      "links",
      `shorten says on ${link.name} to fit ${String(labelLines)} lines in ${String(Math.max(0, Math.floor(room)))} px. Keep how it travels in over`,
    )
  const straight = (link: Link, group: readonly Link[]) =>
    endLabels &&
    link.from.frame !== true &&
    link.to.frame !== true &&
    link.from.row === link.to.row &&
    link.from.slot === link.to.slot &&
    group.filter(({ from, to }) => from === link.from || to === link.to).length === 1
  const bent = (group: readonly Link[]) => group.filter((link) => !straight(link, group))
  const lanesWidth = (group: readonly Link[]) => Math.max(0, bent(group).length - 1) * laneStep
  const laneStart = (group: readonly Link[]) =>
    clearance / 2 + (group.some(({ from }) => from.frame === true) ? inset : 0)
  const spaces = gutters.map((group) =>
    endLabels && bent(group).length > 0
      ? laneStart(group) + lanesWidth(group) + 2 * labelRun
      : clearance + lanesWidth(group),
  )
  const compact = gutters.map((group, index) => {
    const space = spaces[index]!
    const long = group.find((link) => labelIn(link, maxGutter - space, kit, labelLines) === undefined)
    if (long !== undefined) shorten(long, maxGutter - space)
    let low = gutterFloor
    let high = Math.floor(maxGutter)
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if (group.every((link) => labelIn(link, middle - space, kit, labelLines) !== undefined)) high = middle
      else low = middle + 1
    }
    return low
  })
  const gutterWidth = compact.reduce((sum, next) => sum + next, 0)
  if (gutterWidth > gutterRoom) {
    const widest = compact.indexOf(Math.max(...compact))
    const long = gutters[widest]!.find(
      (link) => labelIn(link, compact[widest]! - spaces[widest]! - 1, kit, labelLines) === undefined,
    )
    if (long !== undefined) shorten(long, compact[widest]! - spaces[widest]! - (gutterWidth - gutterRoom))
    refuse(
      "elements",
      `the stage columns need ${String(Math.ceil(width + gutterWidth - gutterRoom))} px: split the flow`,
    )
  }
  const { cardWidth, gaps } = spread({
    width,
    fixedWidth,
    stages: stages.length,
    card: cardFloor,
    gutters: compact,
    gutterLimit,
    growth,
  })
  const titleWidth = (stage: string) =>
    kit.labelSize(keyFor(stage), "label").w +
    (headIcon(stage) === "" ? 0 : kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.iconGap}"))
  const longStage = stages.find((stage) => titleWidth(stage) > cardWidth)
  if (longStage !== undefined) refuse("elements", `shorten the stage name ${longStage} to fit its column`)
  const columnWidth = cardWidth + 2 * inset
  const xs = stages.map(
    (_, column) => rowHeading + column * columnWidth + gaps.slice(0, column).reduce((sum, next) => sum + next, 0),
  )
  const labels = gutters.map((group, index) => {
    const room = gaps[index]! - spaces[index]!
    return new Map(group.map((link) => [link.name, labelIn(link, room, kit, labelLines) ?? shorten(link, room)]))
  })
  const tallestLabel = Math.max(
    0,
    ...labels.flatMap((group) => [...group.values()].map((label) => kit.labelSize(label).h)),
  )
  const dropRoom = cardWidth + 2 * inset - 2 * clearance
  const turned = turnLinks(drops, (link) => labelIn(link, dropRoom, kit, labelLines) ?? shorten(link, dropRoom), kit)
  const portClearance = tallestLabel + 2 * clearance
  const cardHeight = cardHeightOf(parts, cardWidth, portClearance, kit)
  const headingGap = kit.number("{part.boundary.zone.gap}")
  const noteHeight = Math.max(
    0,
    ...stages.map((stage) => {
      const note = notes.get(stage)?.trim() ?? ""
      return note === "" ? 0 : Math.ceil(kit.labelSize(note, "caption", cardWidth).h) + headingGap
    }),
  )
  const top = inset + Math.max(...headings) + headingGap + noteHeight
  const placeRows = (rowGap: number) => {
    const heights = rows.map(
      (_, row) => Math.max(...cells.map((column) => column[row]!.length)) * (cardHeight + rowGap),
    )
    const starts = rows.map((_, row) => top + heights.slice(0, row).reduce((sum, next) => sum + next, 0))
    const card = ({ row, slot }: Cell) => starts[row]! + slot * (cardHeight + rowGap)
    const at = (cell: Cell) => {
      if (cell.frame !== true) return card(cell)
      const placed = cells[cell.stage]!.flat().map(card)
      if (placed.length === 0) refuse("links", `${keyFor(stages[cell.stage]!)} holds no part to link from`)
      return (Math.min(...placed) + Math.max(...placed)) / 2
    }
    return { rowY: starts, y: at, height: top + heights.reduce((sum, next) => sum + next, 0) - rowGap + inset }
  }
  const shortfall = (rowAt: (cell: Cell) => number) =>
    Math.max(
      0,
      ...gutters.flatMap((group, column) =>
        forwardWires(group, rowAt).map((wire) => {
          const rise = Math.abs(rowAt(wire.from) + cardHeight * wire.start - rowAt(wire.to) - cardHeight * wire.end)
          if (rise < 1 || endLabels) return 0
          return kit.labelSize(labels[column]!.get(wire.name)!).h + clearance + 2 * labelRun - rise
        }),
      ),
      ...turned.shortfalls(rowAt, cardHeight, clearance + 2 * labelRun),
    )
  let rowGap = gap
  for (let round = 0; round < kit.number("{sizing.stageLayout.gapRounds}"); round += 1)
    rowGap += Math.ceil(shortfall(placeRows(rowGap).y))
  const { rowY, y, height: diagramHeight } = placeRows(rowGap)
  const children = stages.map((stage, column) => {
    const title = keyFor(stage)
    const contentY = ownInset + headings[column]! + headingGap
    const cards = cells[column]!.flat().map((cell) =>
      stageCard(cell, keyFor, cardStyle, { x: extra, y: y(cell) - contentY, w: cardWidth, h: cardHeight }, kit),
    )
    const note = notes.get(stage)?.trim() ?? ""
    const noted =
      note === ""
        ? []
        : [
            kit.part(
              "label",
              { name: `${title} note`, text: note, size: "caption" },
              place(extra, top - noteHeight - contentY, cardWidth, noteHeight - headingGap),
            ),
          ]
    return stageColumn(
      title,
      { x: xs[column]!, w: columnWidth, h: diagramHeight },
      contentY,
      [...noted, ...cards],
      kit,
      headIcon(stage),
    )
  })
  const laneNames = namedRows
    ? rowNames.map((name, row) =>
        kit.part(
          "label",
          { name: `Lane ${String(row + 1)}`, text: name, size: "small", weight: "bold", alignV: "center" },
          place(0, rowY[row]!, rowHeading - clearance, cardHeight),
        ),
      )
    : []
  const lanes = new Map<string, readonly Channel[]>()
  const across = (cell: Cell, fraction: number) =>
    cell.frame === true ? (y(cell) + cardHeight * fraction) / diagramHeight : fraction
  const along = (cell: Cell, fraction: number) =>
    cell.frame === true ? (inset + cardWidth * fraction) / columnWidth : fraction
  const bottomOf = (cell: Cell) => (cell.frame === true ? diagramHeight : y(cell) + cardHeight)
  const arrows = gutters.flatMap((group, column) => {
    const wires = gutterLanes(forwardWires(group, y), y, cardHeight, refuse)
    return wires.map((wire, index) => {
      const offset = (index - (wires.length - 1) / 2) * laneStep
      const start = xs[column]! + columnWidth
      const turning = wires.filter((each) => !straight(each, group))
      const at = endLabels
        ? start +
          laneStart(group) +
          Math.max(
            0,
            turning.findIndex(({ name }) => name === wire.name),
          ) *
            laneStep
        : start + gaps[column]! / 2 + offset
      const labelX =
        turning.length === 0
          ? start + gaps[column]! / 2
          : (start + laneStart(group) + lanesWidth(group) + start + gaps[column]!) / 2
      const channels: readonly Channel[] = [{ axis: "x", at }]
      lanes.set(wire.name, channels)
      const dy = Math.abs(y(wire.from) + cardHeight * wire.start - y(wire.to) - cardHeight * wire.end)
      const left = at - xs[column]! - columnWidth + (wire.from.frame === true ? 0 : inset)
      const right = xs[column + 1]! - at + (wire.to.frame === true ? 0 : inset)
      const labelAt = endLabels
        ? (left + dy + labelX - at) / (left + dy + right)
        : wire.from.frame === true || wire.to.frame === true
          ? (left + dy / 2) / (left + dy + right)
          : 1 / 2 + (dy < 1 ? 0 : offset / (gaps[column]! + 2 * inset + dy))
      const ends = { ...wire, start: across(wire.from, wire.start), end: across(wire.to, wire.end) }
      return drawWire(ends, keyFor, labels[column]!.get(wire.name)!, channels, labelAt, kit)
    })
  })
  const turnArrows = turned.arrows(y, keyFor, lanes)
  const bodyWidth = xs.at(-1)! + columnWidth
  const loopClearance = kit.number("{sizing.stageLayout.loopClearance}")
  const x = (cell: Cell, port: number) => xs[cell.stage]! + inset + cardWidth * port
  const returns: {
    readonly wire: ReturnType<typeof returnWires>[number]
    readonly label: string
    readonly depth: number
  }[] = []
  for (const wire of returnWires(loops, x, refuse)) {
    const room = wire.right - wire.left - clearance - (endLabels ? 2 * labelRun : 0)
    const inside = returns.filter(({ wire: other }) => other.left < wire.right && wire.left < other.right)
    returns.push({
      wire,
      label: labelIn(wire, room, kit, labelLines) ?? shorten(wire, room),
      depth: Math.max(-1, ...inside.map(({ depth }) => depth)) + 1,
    })
  }
  const depths = Math.max(-1, ...returns.map(({ depth }) => depth)) + 1
  const centres: number[] = []
  let bottom = diagramHeight
  for (let depth = 0; depth < depths; depth += 1) {
    const h = Math.max(...returns.filter((one) => one.depth === depth).map(({ label }) => kit.labelSize(label).h))
    centres.push(bottom + loopClearance + h / 2)
    bottom += 2 * loopClearance + h
  }
  const loopArrows = returns.map(({ wire, label, depth }) => {
    const dx = wire.right - wire.left
    const at = centres[depth]!
    const channels: readonly Channel[] = [{ axis: "y", at }]
    lanes.set(wire.name, channels)
    const from = at - bottomOf(wire.from)
    const to = at - bottomOf(wire.to)
    const labelAt = (from + dx / 2) / (from + dx + to)
    const ends = { ...wire, start: along(wire.from, wire.start), end: along(wire.to, wire.end) }
    return drawWire(ends, keyFor, label, channels, labelAt, kit)
  })
  return {
    child: {
      type: "frame",
      name: "System",
      props: { ...place(0, 0, bodyWidth, Math.ceil(bottom)), absolute: false, layout: { mode: "none" } },
      children: [...children, ...laneNames, ...arrows, ...turnArrows, ...loopArrows],
    },
    lanes,
    cards: new Map(
      cells
        .flat(2)
        .map((cell) => [cell.part.name.trim(), place(xs[cell.stage]! + inset, y(cell), cardWidth, cardHeight).box]),
    ),
    titles: stages.map((stage, column) => {
      const { w, h } = kit.labelSize(keyFor(stage), "label")
      return place(xs[column]! + ownInset, ownInset, w, h).box
    }),
  }
}

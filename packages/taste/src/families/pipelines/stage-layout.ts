import { type LayoutFrame, type Place } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { stageTurns, turnLinks } from "./stage-turns.js"
import { stageGrid } from "./stage-grid.js"
import { stageColumn } from "./stage-column.js"
import { edgePads, type Field, fieldPad, fielded, tabHeight } from "./stage-fields.js"
import { cardHeightOf, type CardStyle, serviceLook, stageCard, textHeightOf } from "./stage-card.js"
import { dropArrow, dropRoom } from "./stage-drops.js"
import { headingWidth, laneNamesOf } from "./stage-lanes.js"
import { endLabelling } from "./stage-ends.js"
import { rowPlacer, shortfallOf } from "./stage-rows.js"
import { gutterArrows } from "./stage-gutters.js"
import { partWords } from "./stage-words.js"
import { refuseOverlong } from "./stage-bytes.js"
import { refuseWideTitle } from "./stage-title.js"
import { columnWidths } from "./stage-widths.js"
import { gutterNeeds } from "./stage-needs.js"
import { filledGaps } from "./stage-gaps.js"
import { gutterLabels } from "./stage-labels.js"
import type { layersOf, ZonePart } from "../zones/index.js"
import {
  type Cell,
  drawWire,
  lineLabel,
  labelIn,
  laneLimit,
  type Link,
  type Refuse,
  returnWires,
  spread,
} from "./stage-wires.js"
import type { Channel, ZoneLink } from "../zones/index.js"

export { labelIn, laneLimit } from "./stage-wires.js"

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
  readonly labelRun?: number
  readonly endLabels?: boolean
  readonly turns?: boolean
  readonly drops?: boolean
  readonly laneBands?: boolean
  readonly rowGap?: number
  readonly verbs?: boolean
  readonly beside?: boolean
  readonly height?: number
  readonly lights?: (link: ZoneLink) => boolean
  readonly litNames?: ReadonlySet<string>
  readonly field?: { readonly name: string; readonly stages: readonly string[] }
  readonly gutterReturns?: boolean
  readonly share?: number
  readonly title?: string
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

export function laidStages(
  {
    parts: source,
    links,
    refuse,
    width: available,
    limits = { most: source.length, across: source.length },
    cardStyle = () => ({}),
    notes = new Map(),
    turns = false,
    drops: dropping = false,
    laneBands = false,
    verbs = false,
    beside = false,
    lights = () => false,
    litNames = new Set(),
    field,
    gutterReturns = false,
    title,
    ...sizes
  }: StageLayoutInput,
  kit: Kit,
): StageLayout {
  const {
    gutterLimit: gutterMost = kit.number("{sizing.stageLayout.gutter.max}"),
    cardFloor: floor = kit.number("{sizing.serviceCard.w}"),
    labelLines = kit.number("{sizing.stageLayout.labelLines}"),
    inset: baseInset = kit.number("{sizing.stageLayout.inset}"),
    laneStep = kit.number("{sizing.stageLayout.laneStep}"),
    endLabels = false,
    labelRun = kit.number("{sizing.stageLayout.labelRun}"),
    rowGap: gap = kit.number("{sizing.stageLayout.rowGap}"),
  } = sizes
  const width = available ?? kit.number("{layout.region.body.w}")
  refuseWideTitle(title, width, kit, refuse)
  const { parts, stages, rows, namedRows, rowNames, keyFor, cells, edges } = stageGrid({
    parts: source,
    links,
    refuse,
    limits,
    frameEnds: true,
    turns,
    drops: dropping,
    returnsAnywhere: gutterReturns,
  })
  const { gutters, loops, drops: turnDrops } = stageTurns(edges, stages.length, turns, gutterReturns)
  const drops = turns ? [] : edges.filter(({ from, to }) => from.stage === to.stage)
  const single = rows.length === 1 && loops.length === 0 && drops.length === 0 && turnDrops.length === 0
  const deepest = rows.reduce((sum, _, row) => sum + Math.max(...cells.map((column) => column[row]!.length)), 0)
  const look = serviceLook(kit, beside ? "beside" : "stacked", {
    columns: stages.length,
    rows: deepest,
  })
  const stacked = look.form === "stacked"
  const said = partWords(
    { cells: cells.flat(2), parts, stages, keyFor, field, joins: stacked && look.size === "row" },
    kit,
  )
  refuseOverlong(parts, said, refuse)
  const wordsAt = (cell: Cell) => said.get(cell.part.name.trim())!
  const byName = new Set(cells.flat(2).map((cell) => cell.part.name.trim()))
  const litLinks = new Set(edges.filter((_, at) => lights(links[at]!)).map(({ name }) => name))
  const litParts = new Set(
    edges
      .filter(({ name }) => litLinks.has(name))
      .flatMap(({ from, to }) => [from, to])
      .flatMap((cell) => (cell.frame === true ? [] : [cell.part.name.trim()])),
  )
  const lit = (cell: Cell) => litParts.has(cell.part.name.trim()) || litNames.has(cell.part.name.trim())
  const dropsFrom = (column: number) =>
    [...drops, ...(turns ? turnDrops : [])].filter((link) => link.from.stage === column)
  const ownInset = kit.number("{part.boundary.zone.inset}")
  const { textWidths, rawInks, insets } = columnWidths(
    {
      stages,
      cells,
      wordsAt,
      words: said,
      keyFor,
      look,
      width,
      share: sizes.share,
      stacked,
      dropsFrom,
      verbs,
      baseInset,
      zoneInset: ownInset,
      refuse,
    },
    kit,
  )
  const cardFloor = stacked ? look.tile : floor
  const gutterLimit = stacked ? width : gutterMost
  const extras = insets.map((each) => each - ownInset)
  const gutterFloor = kit.number("{sizing.stageLayout.gutter}")
  const clearance = kit.number("{sizing.stageLayout.labelClearance}")
  const growth = stacked ? 1 : kit.number("{sizing.stageLayout.growth}")
  const rowHeading = headingWidth(namedRows ? rowNames : [], laneBands ? Math.max(gap, 2 * clearance) : gap, kit)
  const headings = stages.map((stage) => Math.ceil(kit.labelSize(keyFor(stage), "label").h))
  const [leftPad, rightPad] = edgePads(edges, stages, field, kit)
  const fixedWidth = rowHeading + leftPad + rightPad + insets.reduce((sum, each) => sum + 2 * each, 0)
  const gutterRoom = width - fixedWidth - stages.length * cardFloor
  const maxGutter = Math.min(gutterLimit, gutterRoom - (gutters.length - 1) * gutterFloor)
  const shorten = (link: Link, room: number, lane: readonly Link[] = [link]): never =>
    refuse(
      "links",
      [link, ...lane.filter((each) => each !== link && labelIn(each, room, kit, labelLines) === undefined)]
        .map((each) => laneLimit(each, room, kit, labelLines))
        .join("; "),
    )
  const { straight, lanesWidth, laneStart, spaceOf } = endLabelling({
    endLabels,
    laneStep,
    clearance,
    inset: Math.min(...insets),
    labelRun,
  })
  const spaces = gutters.map(spaceOf)
  const compact = gutterNeeds(
    {
      gutters,
      spaces,
      maxGutter,
      gutterFloor,
      gutterRoom,
      width,
      labelLines,
      verbs,
      stacked,
      laneStep,
      insets,
      endLabels,
      straight,
      laneStart,
      lanesWidth,
      labelRun,
      shorten,
      refuse,
    },
    kit,
  )
  const { cardWidth, gaps: spreadGaps } = stacked
    ? { cardWidth: look.tile, gaps: compact }
    : spread({
        width,
        fixedWidth,
        stages: stages.length,
        card: cardFloor,
        gutters: compact,
        gutterLimit: Math.max(gutterLimit, ...compact),
        growth,
      })
  const total = (each: readonly number[]) => each.reduce((sum, next) => sum + next, 0)
  const { gaps, shift } = stacked
    ? filledGaps({ gutters, compact, insets, rawInks, textWidths, cardWidth, width, fixedWidth }, kit)
    : { gaps: spreadGaps, shift: 0 }
  const widths = insets.map((each) => cardWidth + 2 * each)
  const longStage = stages.find(
    (stage, column) => kit.labelSize(keyFor(stage), "label").w > (stacked ? widths[column]! : cardWidth),
  )
  if (longStage !== undefined) refuse("elements", `shorten the stage name ${longStage} to fit its column`)
  const xs = stages.map(
    (_, column) => shift + rowHeading + leftPad + total(widths.slice(0, column)) + total(gaps.slice(0, column)),
  )
  const labels = gutterLabels(
    { gutters, gaps, spaces, insets, stacked, endLabels, laneStart, lanesWidth, laneStep, verbs, labelLines, shorten },
    kit,
  )
  const fallOf = (link: Link) => cardWidth + 2 * extras[link.from.stage]! - clearance
  const dropLabels = new Map(
    drops.map((link) => [
      link.name,
      lineLabel(link, fallOf(link), kit, { verbs }) ??
        labelIn(link, fallOf(link), kit, labelLines) ??
        shorten(link, fallOf(link)),
    ]),
  )
  const tallestLabel = Math.max(
    0,
    ...labels.flatMap((group) => [...group.values()].map((label) => kit.labelSize(label).h)),
  )
  const turnRoom = (link: Link) => widths[link.from.stage]! - 2 * clearance
  const turned = turnLinks(
    turns ? turnDrops : [],
    (link) =>
      lineLabel(link, turnRoom(link), kit, { verbs }) ??
      labelIn(link, turnRoom(link), kit, labelLines) ??
      shorten(link, turnRoom(link)),
    kit,
  )
  const portClearance = tallestLabel + 2 * clearance
  const pitched = single
    ? cells.filter((column) => column.flat().length === deepest).flatMap((column) => column.flat())
    : cells.flat(2)
  const textHeight = stacked
    ? Math.max(
        0,
        ...stages.map((_, column) => {
          const held = pitched.filter((cell) => cell.stage === column)
          return held.length === 0 ? 0 : textHeightOf(held.map(wordsAt), textWidths[column]!, look, kit)
        }),
      )
    : 0
  const cardHeight = stacked ? look.tile : cardHeightOf([...said.values()], cardWidth, portClearance, look, kit)
  const under = stacked ? look.below : 0
  const headingGap = kit.number("{part.boundary.zone.gap}")
  const noteWidth = (column: number) => (stacked ? textWidths[column]! : cardWidth)
  const noteHeight = Math.max(
    0,
    ...stages.map((stage, column) => {
      const note = notes.get(stage)?.trim() ?? ""
      return note === "" ? 0 : Math.ceil(kit.labelSize(note, "caption", noteWidth(column)).h) + headingGap
    }),
  )
  const framed = [
    ...new Set(
      edges.flatMap(({ from, to }) => [from, to]).flatMap((cell) => (cell.frame === true ? [cell.stage] : [])),
    ),
  ]
  const spanned = field === undefined ? [] : stages.flatMap((stage, at) => (field.stages.includes(stage) ? [at] : []))
  const fieldList: readonly Field[] = [
    ...(spanned.length === 0 || field === undefined ? [] : [{ name: field.name, tab: field.name, stages: spanned }]),
    ...framed
      .filter((stage) => !spanned.includes(stage))
      .map((stage) => ({ name: keyFor(stages[stage]!), tab: keyFor(stages[stage]!), stages: [stage] })),
  ]
  const tab = fieldList.length === 0 ? 0 : tabHeight(kit)
  const block = stacked
    ? Math.max(...headings) + 2 * headingGap + noteHeight
    : baseInset + Math.max(...headings) + headingGap + noteHeight
  const titled = spanned.length === 1 && field?.name.trim() === keyFor(stages[spanned[0]!]!)
  const top = spanned.length > 0 && !titled ? tab + block : Math.max(tab, block)
  const lift = top - block
  const placeRows = rowPlacer({
    cells,
    cardHeight,
    top,
    inset: stacked ? under + textHeight : baseInset,
    centre: single,
    links: edges,
    held: (stage) => refuse("links", `${keyFor(stages[stage]!)} holds no part to link from`),
  })
  const shortfall = shortfallOf(gutters, (column, name) => kit.labelSize(labels[column]!.get(name)!).h, {
    cardHeight: stacked ? cardHeight + under + textHeight : cardHeight,
    room: clearance + (stacked ? 1 : 2) * labelRun,
    endLabels: endLabels || stacked,
    turned,
  })
  let rowGap = stacked ? Math.min(gap, kit.number("{sizing.stageService.rowGap}")) + under + textHeight : gap
  for (let round = 0; round < kit.number("{sizing.stageLayout.gapRounds}"); round += 1)
    rowGap += Math.ceil(shortfall(placeRows(rowGap).y, laneBands ? true : undefined))
  const boundary = laneBands ? gap + Math.ceil(shortfall(placeRows(rowGap, [], gap).y, false)) : rowGap
  const run =
    clearance + kit.number(stacked ? "{sizing.stageService.dropRuns}" : "{sizing.stageLayout.dropRuns}") * labelRun
  const dropRooms = dropRoom(
    drops,
    rows.length,
    (room) => placeRows(rowGap, room, boundary).y,
    stacked ? cardHeight + under + textHeight : cardHeight,
    (link) => kit.labelSize(dropLabels.get(link.name)!).h + run,
  )
  const { rowY, y, height: laidHeight } = placeRows(rowGap, dropRooms, boundary)
  const pad = fieldList.length === 0 ? 0 : fieldPad(kit)
  const diagramHeight = laidHeight + pad
  const lanes = new Map<string, readonly Channel[]>()
  const lowerKey = (name: string) => (stacked && byName.has(name.trim()) ? `${keyFor(name)} words` : keyFor(name))
  const turnArrows = turned.arrows(y, keyFor, lanes, litLinks, lowerKey)
  const within = [
    ...(turns ? turnDrops : []).map((link, at) => ({ stage: link.from.stage, arrow: turnArrows[at]! })),
    ...drops.map((link) => ({
      stage: link.from.stage,
      arrow: dropArrow(
        link,
        dropLabels.get(link.name)!,
        { from: lowerKey(link.from.part.name), to: keyFor(link.to.part.name) },
        kit,
        litLinks.has(link.name),
      ),
    })),
  ]
  const columns = stages.map((stage, column) => {
    const title = keyFor(stage)
    const contentY = ownInset + headings[column]! + headingGap
    const stageCards = cells[column]!.flat().flatMap((cell) =>
      stageCard(
        cell,
        keyFor(cell.part.name),
        wordsAt(cell),
        lit(cell),
        { x: extras[column]!, y: y(cell) - contentY, w: cardWidth, h: cardHeight, text: textWidths[column]! },
        look,
        kit,
      ),
    )
    const note = notes.get(stage)?.trim() ?? ""
    const noted =
      note === ""
        ? []
        : [
            kit.part(
              "label",
              { name: `${title} note`, text: note, size: "caption", ...(stacked ? { align: "center" } : {}) },
              place(
                extras[column]! + (cardWidth - noteWidth(column)) / 2,
                top - noteHeight - contentY,
                noteWidth(column),
                noteHeight - headingGap,
              ),
            ),
          ]
    return stageColumn(
      title,
      { x: xs[column]!, w: widths[column]!, h: diagramHeight },
      contentY,
      [...noted, ...stageCards, ...within.filter((each) => each.stage === column).map(({ arrow }) => arrow)],
      kit,
      {
        inset: ownInset,
        ...(stacked
          ? { align: "center" as const, rise: ownInset - lift, indent: 0 }
          : { indent: insets[column]!, rise: -lift }),
        heading: (!framed.includes(column) || spanned.includes(column)) && !(titled && spanned.includes(column)),
      },
    )
  })
  const children = fielded(columns, fieldList, { xs, widths, height: diagramHeight }, kit)
  const laneNames = laneNamesOf(
    {
      names: namedRows ? rowNames : [],
      starts: rowY,
      slots: rows.map((_, row) => Math.max(...cells.map((column) => column[row]!.length))),
      rules: laneBands,
      labelWidth: rowHeading - clearance,
      cardHeight,
      gap: rowGap,
      drops,
      labels: dropLabels,
      cardY: y,
      xs,
      widths,
      clearance,
    },
    kit,
  )
  const wordsWidth = (cell: Cell) => Math.max(cardWidth, textWidths[cell.stage]!)
  const across = (cell: Cell, fraction: number) =>
    cell.frame === true ? (y(cell) + cardHeight * fraction) / diagramHeight : fraction
  const along = (cell: Cell, fraction: number) =>
    cell.frame === true
      ? (pad + insets[cell.stage]! + cardWidth * fraction) / (widths[cell.stage]! + 2 * pad)
      : stacked
        ? ((wordsWidth(cell) - cardWidth) / 2 + cardWidth * fraction) / wordsWidth(cell)
        : fraction
  const bottomOf = (cell: Cell) =>
    cell.frame === true
      ? diagramHeight
      : y(cell) + cardHeight + (stacked ? under + textHeightOf([wordsAt(cell)], wordsWidth(cell), look, kit) : 0)
  const arrows = gutterArrows(
    {
      gutters,
      labels,
      y,
      cardHeight,
      stacked,
      clearance,
      top,
      diagramHeight,
      refuse,
      xs,
      widths,
      gaps,
      endLabels,
      laneStep,
      laneStart,
      lanesWidth,
      straight,
      pad,
      insets,
      across,
      keyFor,
      litLinks,
      lanes,
    },
    kit,
  )
  const bodyWidth = xs.at(-1)! + widths.at(-1)! + rightPad + shift
  const loopClearance = stacked
    ? kit.number("{sizing.stageService.rowGap}") - look.below / 2
    : kit.number("{sizing.stageLayout.loopClearance}")
  const x = (cell: Cell, port: number) => xs[cell.stage]! + insets[cell.stage]! + cardWidth * port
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
  let trailing = 0
  for (let depth = 0; depth < depths; depth += 1) {
    const h = Math.max(...returns.filter((one) => one.depth === depth).map(({ label }) => kit.labelSize(label).h))
    centres.push(bottom + loopClearance + h / 2)
    bottom += 2 * loopClearance + h
    trailing = loopClearance + h / 2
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
    return drawWire(ends, lowerKey, label, channels, labelAt, kit, { lit: litLinks.has(wire.name) })
  })
  return {
    child: {
      type: "frame",
      name: "System",
      props: {
        ...place(
          0,
          0,
          bodyWidth,
          Math.ceil(
            centres.length > 0 || fieldList.length > 0 || !stacked
              ? bottom - trailing
              : Math.max(0, ...cells.flat(2).map(bottomOf)),
          ),
        ),
        absolute: false,
        layout: { mode: "none" },
      },
      children: [...children, ...laneNames, ...arrows, ...loopArrows],
    },
    lanes,
    cards: new Map(
      cells
        .flat(2)
        .map((cell) => [
          cell.part.name.trim(),
          place(xs[cell.stage]! + insets[cell.stage]!, y(cell), cardWidth, cardHeight).box,
        ]),
    ),
    titles: stages.map((stage, column) => {
      const { w, h } = kit.labelSize(keyFor(stage), "label")
      return place(xs[column]! + (stacked ? (widths[column]! - w) / 2 : insets[column]!), stacked ? 0 : ownInset, w, h)
        .box
    }),
  }
}

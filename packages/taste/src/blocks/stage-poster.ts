import { drawBlock, type Child, type LayoutFrame } from "../block-tree.js"
import { joinLastWords } from "../last-words.js"
import type { Kit } from "../parts/define-part.js"
import {
  badge,
  place,
  posterIcon,
  posterSizes,
  posterText,
  stepsPanel,
  type BadgeColors,
  type CardLook,
  type PosterSizes,
} from "./poster-marks.js"
import type { Rect as Box } from "./poster-routes.js"
import { pairedRoutes } from "./poster-pairs.js"
import { routeLinks, type Boxed, type Rect } from "./poster-routes.js"
import { stageColumn, stageGrid, type StageLayoutInput } from "./stage-layout.js"
import { type CardText, type KindRoom, labelledWords } from "./card-labels.js"
import { keysFor, type ZonePart } from "./zone-layout.js"
import { type Channel, laneArrow } from "./zone-links.js"

type Refuse = (field: string, note: string) => never
const stageBadge: BadgeColors = { disc: { var: "text" }, ink: { var: "background" } }
type PosterLink = { readonly from: string; readonly to: string; readonly says: string; readonly over: string }

export type StagePoster = {
  readonly system: LayoutFrame
  readonly steps: LayoutFrame
  readonly lanes: ReadonlyMap<string, readonly Channel[]>
}

export type PosterLook = { readonly outline?: false; readonly focusWeight?: `{${string}}` }

function lookOf(
  { tone, emphasis }: ReturnType<NonNullable<StageLayoutInput["cardStyle"]>>,
  { outline, focusWeight }: PosterLook = {},
): CardLook {
  const focused = emphasis === "emphasised"
  return {
    fills: [
      tone === "light"
        ? { kind: "solid", color: { var: "accent1" }, opacity: "{opacity.400}" }
        : { kind: "solid", color: { var: "background2" } },
    ],
    strokes: outline === false && !focused ? [] : [{ kind: "solid", color: { var: focused ? "accent1" : "text2" } }],
    stroke: { weight: (focused ? focusWeight : undefined) ?? "{stroke.regular}", align: "inside", dash: "solid" },
  }
}

const nameOf = ({ name }: ZonePart) => `**${name.trim()}**`
const bodyOf = (part: ZonePart, cards: CardText, room: KindRoom) => {
  const { type, technology, does } = part
  const kind =
    cards === "labelled"
      ? labelledWords(part, room).context
      : [type.trim(), technology.trim()].filter(Boolean).join(" · ")
  return [joinLastWords(kind), joinLastWords(does.trim())].filter(Boolean).join("\n")
}

type CardRows = { readonly name: number; readonly body: number }

function cardRowsOf(
  parts: readonly ZonePart[],
  width: number,
  kit: Kit,
  { iconSide }: PosterSizes,
  cards: CardText,
): CardRows {
  const name = Math.ceil(Math.max(iconSide, ...parts.map((part) => kit.labelSize(nameOf(part), "caption").h)))
  const body = Math.ceil(
    Math.max(...parts.map((part) => kit.labelSize(bodyOf(part, cards, { kit, width }), "caption", width).h)),
  )
  return { name, body }
}

function stageCard(
  key: string,
  at: Box,
  {
    part,
    look,
    pad,
    rows,
    cards,
    kit,
  }: {
    readonly part: ZonePart
    readonly look: CardLook
    readonly pad: number
    readonly rows: CardRows
    readonly cards: CardText
    readonly kit: Kit
  },
  { inset, iconSide }: PosterSizes,
): Child {
  const icon = part.icon?.trim() ?? ""
  const top = (at.h - rows.name - rows.body) / 2
  const nameX = pad + (icon === "" ? 0 : iconSide + inset / 2)
  return drawBlock({
    type: "frame",
    name: key,
    props: { ...place(at), layout: { mode: "none" }, ...look },
    children: [
      ...(icon === ""
        ? []
        : [posterIcon(`${key} icon`, icon, { x: pad, y: top + (rows.name - iconSide) / 2, w: iconSide, h: iconSide })]),
      posterText(`${key} name`, nameOf(part), { x: nameX, y: top, w: at.w - nameX - pad, h: rows.name }),
      posterText(
        `${key} label`,
        bodyOf(part, cards, { kit, width: at.w - 2 * pad }),
        { x: pad, y: top + rows.name, w: at.w - 2 * pad, h: rows.body },
        { top: true },
      ),
    ],
  })
}

type Bands = {
  readonly above: ZonePart
  readonly below: ZonePart
  readonly reply?: (link: { readonly from: string; readonly to: string }) => boolean
}
type Handoff = PosterLink & { readonly band: "above" | "below"; readonly card: string; readonly down: boolean }

function handoffsOf(links: StageLayoutInput["links"], { above, below }: Bands, refuse: Refuse) {
  const bands = new Map([
    [above.name.trim(), "above" as const],
    [below.name.trim(), "below" as const],
  ])
  const inner: StageLayoutInput["links"][number][] = []
  const handoffs: Handoff[] = []
  for (const { from: source, to: target, says = "", over } of links) {
    const [from, to] = [source.trim(), target.trim()]
    const band = bands.get(from) ?? bands.get(to)
    if (band === undefined) {
      inner.push({ from, to, says, over })
      continue
    }
    if (says.trim().split(/\s+/).length < 2) refuse("links", `${from} to ${to}: use two words or more in says`)
    const down = band === "above" ? bands.has(from) : bands.has(to)
    handoffs.push({ from, to, says: says.trim(), over: over.trim(), band, card: bands.has(from) ? to : from, down })
  }
  return { inner, handoffs }
}

function bandChildren(
  {
    bands,
    links,
    numberOf,
    lanes,
    cards,
    headings,
    look: { pad, rows, cardStyle, posterLook, cardText },
    size,
    keys,
  }: {
    readonly bands: Bands
    readonly links: readonly Handoff[]
    readonly numberOf: (link: Handoff) => number
    readonly lanes: readonly Child[]
    readonly cards: ReadonlyMap<string, Boxed>
    readonly headings: readonly Rect[]
    readonly look: {
      readonly pad: number
      readonly rows: CardRows
      readonly cardStyle: NonNullable<StageLayoutInput["cardStyle"]>
      readonly posterLook?: PosterLook
      readonly cardText: CardText
    }
    readonly size: { readonly w: number; readonly card: number; readonly gap: number; readonly lanes: number }
    readonly keys: (name: string) => string
  },
  kit: Kit,
  sizes: PosterSizes & { readonly badgeColors: BadgeColors },
): readonly Child[] {
  const { badgeSide, clearance } = sizes
  const lanesY = size.card + size.gap
  const edges = {
    above: { x: 0, y: 0, w: size.w, h: size.card },
    below: { x: 0, y: lanesY + size.lanes + size.gap, w: size.w, h: size.card },
  }
  const band = (part: ZonePart, at: Rect) =>
    stageCard(
      keys(part.name),
      at,
      { part, look: lookOf(cardStyle(part), posterLook), pad, rows, cards: cardText, kit },
      sizes,
    )
  const lines = [...cards].flatMap(([name, { at }]) => {
    const card = { ...at, y: at.y + lanesY }
    const heading = headings.findLast((each) => each.x <= at.x)
    return (["above", "below"] as const).flatMap((side) => {
      const own = links.filter((link) => link.card === name && link.band === side)
      const left = side === "above" && heading !== undefined ? heading.x + heading.w : card.x + badgeSide
      const step = (card.x + card.w - badgeSide - left) / Math.max(1, own.length)
      return own.flatMap((link, index): readonly Child[] => {
        const x = Math.round(left + step * (index + 1 / 2))
        const edge = edges[side]
        const [start, end] = link.down === (side === "above") ? [edge, card] : [card, edge]
        const gapTop = side === "above" ? size.card : lanesY + size.lanes
        const name = `${keys(link.from)} to ${keys(link.to)}`
        const arrow = kit.part("arrow", {
          name,
          from: keys(link.from),
          to: keys(link.to),
          direction: link.down ? "down" : "up",
          ...(bands.reply?.(link) ? { message: "reply" as const } : {}),
        })
        const number = numberOf(link)
        const mark = { x: x + clearance, y: gapTop + (size.gap - badgeSide) / 2, w: badgeSide, h: badgeSide }
        return [
          laneArrow(arrow, [{ axis: "x", at: x }], {
            from: (x - start.x) / start.w,
            to: (x - end.x) / end.w,
            labelAt: undefined,
          }),
          badge(`${name} step ${String(number)}`, number, mark, sizes.badgeColors),
        ]
      })
    })
  })
  return [
    band(bands.above, edges.above),
    {
      type: "frame",
      name: "Lanes",
      props: { ...place({ x: 0, y: lanesY, w: size.w, h: size.lanes }), layout: { mode: "none" } },
      children: lanes,
    },
    band(bands.below, edges.below),
    ...lines,
  ]
}

export function stagePoster(
  {
    room,
    split,
    key,
    bands,
    look,
    returnsAnywhere,
    inputOrder = false,
    pairedReturns = false,
    firstLine = false,
    gutter: posterGutter,
    clearOfFrames = false,
    routeApart = false,
    ...input
  }: Omit<StageLayoutInput, "width"> & {
    readonly look?: PosterLook
    readonly inputOrder?: boolean
    readonly pairedReturns?: boolean
    readonly firstLine?: boolean
    readonly gutter?: number
    readonly clearOfFrames?: boolean
    readonly routeApart?: boolean
    readonly returnsAnywhere?: boolean
    readonly room: Rect
    readonly split: Refuse
    readonly key?: (at: Box) => LayoutFrame
    readonly bands?: Bands
  },
  kit: Kit,
): StagePoster {
  const sizes = { ...posterSizes(kit), badgeColors: stageBadge }
  const { gap } = sizes
  const { refuse, cardStyle = () => ({}), cards: cardText = "bracketed" } = input
  const { inner, handoffs } =
    bands === undefined ? { inner: input.links, handoffs: [] } : handoffsOf(input.links, bands, refuse)
  const { parts, stages, rows, namedRows, rowNames, keyFor, cells, edges } = stageGrid(
    { ...input, links: inner, returnsAnywhere: returnsAnywhere === true },
    kit,
  )
  const column = (name: string) =>
    cells.findIndex((stage) => stage.some((row) => row.some(({ part }) => part.name.trim() === name)))
  const order = ({ band, down }: Handoff) => (band === "above" ? (down ? 0 : 2) : 1)
  const bandLinks = handoffs.toSorted((a, b) => column(a.card) - column(b.card) || order(a) - order(b))
  const ordered: readonly PosterLink[] = edges
    .toSorted(
      (a, b) =>
        (inputOrder ? edges.indexOf(a) - edges.indexOf(b) : 0) ||
        a.from.stage - b.from.stage ||
        a.from.row - b.from.row ||
        a.from.slot - b.from.slot ||
        a.to.row - b.to.row ||
        a.to.slot - b.to.slot,
    )
    .map(({ from, to, says, over }): PosterLink => ({
      from: from.part.name.trim(),
      to: to.part.name.trim(),
      says,
      over,
    }))
    .concat(bandLinks)
  const columns = kit.number("{sizing.stageLayout.poster.steps}")
  const said = ordered.map(({ says, over }) => ({ says, over, words: says.trim() }))
  const { height: stepsHeight } = stepsPanel(said, { ...room, columns }, kit, split, sizes)
  const roomHeight = room.h - stepsHeight - gap
  const inset = input.inset ?? kit.number("{sizing.stageLayout.inset}")
  const ownInset = kit.number("{part.boundary.zone.inset}")
  const least = kit.number("{sizing.stageLayout.poster.rowGap}")
  const most = kit.number("{sizing.stageLayout.rowGap}")
  const gutter = posterGutter ?? kit.number("{sizing.stageLayout.gutter}")
  const headingGap = kit.number("{part.boundary.zone.gap}")
  const width = room.w
  const rowHeading = namedRows
    ? Math.ceil(Math.max(...rowNames.map((name) => kit.labelSize(name, "label").w))) + least
    : 0
  const columnWidth = Math.floor((width - rowHeading - (stages.length - 1) * gutter) / stages.length)
  const cardWidth = columnWidth - 2 * inset
  const longStage = stages.find((stage) => kit.labelSize(keyFor(stage), "label").w > cardWidth)
  if (longStage !== undefined) refuse("elements", `shorten the stage name ${longStage} to fit its column`)
  const pad = kit.number("{sizing.stageLayout.poster.cardInset}")
  const banded = bands === undefined ? [] : [bands.above, bands.below]
  const cardRows = cardRowsOf(parts, cardWidth - 2 * pad, kit, sizes, cardText)
  const bandRows = banded.length === 0 ? cardRows : cardRowsOf(banded, width - 2 * pad, kit, sizes, cardText)
  const bandHeight = Math.max(sizes.badgeSide, bandRows.name + bandRows.body + sizes.inset)
  const cardHeight = Math.max(sizes.badgeSide, cardRows.name + cardRows.body + sizes.inset)
  const headingOf = stages.map((stage) =>
    Math.ceil(Math.max(kit.number("{part.boundary.zone.icon}"), kit.labelSize(keyFor(stage), "label").h)),
  )
  const heading = Math.max(...headingOf)
  const top = inset + heading + headingGap
  const loops = edges.some(({ from, to }) => to.stage < from.stage)
  const slots = rows.map((_, row) => Math.max(...cells.map((column) => column[row]!.length)))
  const stacked = (between: number) =>
    top + slots.reduce((sum, count) => sum + count, 0) * (cardHeight + between) - between + inset
  const bandGap = Math.max(kit.number("{sizing.stageLayout.bandGap}"), sizes.badgeSide + 2 * sizes.clearance)
  const bandSpace = bands === undefined ? 0 : 2 * (bandHeight + bandGap)
  const tallest = stacked(least) + (loops ? sizes.badgeSide + 2 * gap : 0) + bandSpace
  if (tallest > roomHeight)
    split(
      "elements",
      `these stages need ${String(tallest)} px of height and the poster has ${String(roomHeight)} above its steps. Shorten names and jobs`,
    )
  const gaps = Math.max(1, slots.reduce((sum, count) => sum + count, 0) - 1)
  const rowGap = Math.min(most, least + Math.floor((roomHeight - tallest) / gaps))
  const heights = slots.map((count) => count * (cardHeight + rowGap))
  const starts = rows.map((_, row) => top + heights.slice(0, row).reduce((sum, next) => sum + next, 0))
  const y = ({ row, slot }: (typeof cells)[number][number][number]) => starts[row]! + slot * (cardHeight + rowGap)
  const columnHeight = top + heights.reduce((sum, next) => sum + next, 0) - rowGap + inset
  const lanesHeight = columnHeight + (loops ? sizes.badgeSide + 2 * gap : 0)
  const height = lanesHeight + bandSpace
  const xs = stages.map((_, column) => rowHeading + column * (columnWidth + gutter))
  const cards = new Map<string, Boxed>()
  const columnFrames = stages.map((stage, column) => {
    const title = keyFor(stage)
    const contentY = ownInset + headingOf[column]! + headingGap
    const drawn = cells[column]!.flat().map((cell) => {
      const at = { x: xs[column]! + inset, y: y(cell), w: cardWidth, h: cardHeight }
      cards.set(cell.part.name.trim(), { at, inside: [title] })
      return stageCard(
        keyFor(cell.part.name),
        { x: inset - ownInset, y: y(cell) - contentY, w: cardWidth, h: cardHeight },
        { part: cell.part, look: lookOf(cardStyle(cell.part), look), pad, rows: cardRows, cards: cardText, kit },
        sizes,
      )
    })
    return stageColumn(title, { x: xs[column]!, w: columnWidth, h: columnHeight }, contentY, drawn, kit)
  })
  const boundaries = stages.map((stage, column) => ({
    at: { x: xs[column]!, y: 0, w: columnWidth, h: columnHeight },
    inside: [keyFor(stage)],
  }))
  const headings = stages.map((stage, column) => ({
    x: xs[column]! + inset,
    y: inset / 2,
    w: kit.labelSize(keyFor(stage), "label").w + kit.number("{part.boundary.zone.icon}") + inset,
    h: heading + sizes.clearance,
  }))
  const systemWidth = xs.at(-1)! + columnWidth
  const left = Math.floor((room.w - systemWidth) / 2)
  const offset = Math.floor((room.h - height - gap - stepsHeight) / 2)
  const stepsHeading = key === undefined ? room.w : Math.floor((room.w - (columns - 1) * gap) / columns)
  const { frame: panel } = stepsPanel(
    said,
    { ...room, y: room.y + offset + height + gap, h: stepsHeight, columns, heading: stepsHeading, firstLine },
    kit,
    split,
    sizes,
  )
  const steps =
    key === undefined
      ? panel
      : { ...panel, children: [...panel.children, key({ x: 0, y: 0, w: room.w, h: sizes.badgeSide })] }
  const pairs = pairedReturns
    ? pairedRoutes({ links: ordered, cards, numberOf: (link) => ordered.indexOf(link) + 1, keyFor }, kit, sizes)
    : undefined
  const { arrows: routedArrows, lanes: routedLanes } = routeLinks(
    {
      links: ordered.filter((link) => !bandLinks.includes(link as Handoff) && !(pairs?.routed.has(link) ?? false)),
      cards,
      boundaries,
      headings,
      room: { x: 0, y: 0, w: systemWidth, h: lanesHeight },
      keepClear: [...boundaries.map(({ at }) => at), ...(pairs?.segments ?? [])],
      clearOfFrames,
      routeApart,
      numberOf: (link) => ordered.indexOf(link) + 1,
      keyFor,
      refuse,
    },
    kit,
    sizes,
  )
  const arrows = [...routedArrows, ...(pairs?.drawn ?? [])]
  const lanes = new Map([...routedLanes, ...(pairs?.lanes ?? [])])
  const laneNames = namedRows
    ? rowNames.map((name, row) =>
        kit.part(
          "label",
          { name: `Lane ${String(row + 1)}`, text: name, size: "small", weight: "bold", alignV: "center" },
          { ...place({ x: 0, y: starts[row]!, w: rowHeading - sizes.clearance, h: cardHeight }), absolute: true },
        ),
      )
    : []
  return {
    system: {
      type: "frame",
      name: "System",
      props: {
        ...place({ x: room.x + left, y: room.y + offset, w: systemWidth, h: height }),
        layout: { mode: "none" },
      },
      children:
        bands === undefined
          ? [...columnFrames, ...laneNames, ...arrows]
          : bandChildren(
              {
                bands,
                links: bandLinks,
                numberOf: (link) => ordered.indexOf(link) + 1,
                lanes: [...columnFrames, ...laneNames, ...arrows],
                cards,
                headings,
                look: { pad, rows: bandRows, cardStyle, cardText, ...(look === undefined ? {} : { posterLook: look }) },
                size: { w: systemWidth, card: bandHeight, gap: bandGap, lanes: lanesHeight },
                keys: keysFor([...parts, ...banded], stages),
              },
              kit,
              sizes,
            ),
    },
    steps,
    lanes,
  }
}

export function stagePosterPage(
  {
    name,
    title,
    subtitle = "",
    ...input
  }: Omit<Parameters<typeof stagePoster>[0], "room"> & {
    readonly name: string
    readonly title: string
    readonly subtitle?: string
  },
  kit: Kit,
): LayoutFrame {
  const { page, gap } = posterSizes(kit)
  if (kit.number("{layout.slide.w}") < page.w)
    input.refuse(
      "size",
      "the poster needs a wide slide (16:9). Switch the deck to wide, or use size slide and split it",
    )
  const aligned = {
    box: { x: 0, y: 0, w: page.w, h: 0, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: "hug" },
  } satisfies Parameters<Kit["part"]>[2]
  const heading = kit.part("label", { name: "Finding", text: title, size: "heading", align: "center" }, aligned)
  const note =
    subtitle.trim() === ""
      ? []
      : [
          kit.part(
            "label",
            { name: "Runtime", text: subtitle, size: "caption", emphasis: "muted", align: "center" },
            aligned,
          ),
        ]
  const noteHeight = note.length === 0 ? 0 : Math.ceil(kit.labelSize(subtitle, "caption", page.w).h) + gap
  const room = {
    x: 0,
    y: 0,
    w: page.w,
    h: page.h - Math.ceil(kit.labelSize(title, "heading", page.w).h) - gap - noteHeight,
  }
  const { system, steps } = stagePoster({ ...input, room }, kit)
  return {
    type: "frame",
    name,
    props: {
      box: { x: 0, y: 0, w: page.w, h: page.h, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed", minW: page.w, minH: page.h },
      layout: { mode: "column", gap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-center" },
    },
    children: [
      heading,
      {
        type: "frame",
        name: "Poster",
        props: { ...place({ x: 0, y: 0, w: page.w, h: room.h }), layout: { mode: "none" } },
        children: [system, steps],
      },
      ...note,
    ],
  }
}

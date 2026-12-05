import { drawBlock, type Child, type LayoutFrame } from "../block-tree.js"
import { joinLastWords } from "../last-words.js"
import type { Kit } from "../parts/define-part.js"
import {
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
import { routeLinks, type Boxed, type Rect } from "./poster-routes.js"
import { stageColumn, stageGrid, type StageLayoutInput } from "./stage-layout.js"
import type { ZonePart } from "./zone-layout.js"
import type { Channel } from "./zone-links.js"

type Refuse = (field: string, note: string) => never
const stageBadge: BadgeColors = { disc: { var: "text" }, ink: { var: "background" } }
type PosterLink = { readonly from: string; readonly to: string; readonly says: string; readonly over: string }

export type StagePoster = {
  readonly system: LayoutFrame
  readonly steps: LayoutFrame
  readonly lanes: ReadonlyMap<string, readonly Channel[]>
}

function lookOf({ tone, emphasis }: ReturnType<NonNullable<StageLayoutInput["cardStyle"]>>): CardLook {
  return {
    fills: [
      tone === "light"
        ? { kind: "solid", color: { var: "accent1" }, opacity: "{opacity.400}" }
        : { kind: "solid", color: { var: "background2" } },
    ],
    strokes: [{ kind: "solid", color: { var: emphasis === "emphasised" ? "accent1" : "text2" } }],
    stroke: { weight: "{stroke.regular}", align: "inside", dash: "solid" },
  }
}

const nameOf = ({ name }: ZonePart) => `**${name.trim()}**`
const bodyOf = ({ type, technology, does }: ZonePart) =>
  [joinLastWords([type.trim(), technology.trim()].filter(Boolean).join(" · ")), joinLastWords(does.trim())]
    .filter(Boolean)
    .join("\n")

type CardRows = { readonly name: number; readonly body: number }

function cardRowsOf(parts: readonly ZonePart[], width: number, kit: Kit, { iconSide }: PosterSizes): CardRows {
  const name = Math.ceil(Math.max(iconSide, ...parts.map((part) => kit.labelSize(nameOf(part), "caption").h)))
  const body = Math.ceil(Math.max(...parts.map((part) => kit.labelSize(bodyOf(part), "caption", width).h)))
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
  }: { readonly part: ZonePart; readonly look: CardLook; readonly pad: number; readonly rows: CardRows },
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
        bodyOf(part),
        { x: pad, y: top + rows.name, w: at.w - 2 * pad, h: rows.body },
        { top: true },
      ),
    ],
  })
}

export function stagePoster(
  {
    room,
    split,
    key,
    ...input
  }: Omit<StageLayoutInput, "width"> & {
    readonly room: Rect
    readonly split: Refuse
    readonly key?: (at: Box) => LayoutFrame
  },
  kit: Kit,
): StagePoster {
  const sizes = { ...posterSizes(kit), badgeColors: stageBadge }
  const { gap } = sizes
  const { refuse, cardStyle = () => ({}) } = input
  const { parts, stages, rows, namedRows, rowNames, keyFor, cells, edges } = stageGrid(input, kit)
  const ordered: readonly PosterLink[] = edges
    .toSorted(
      (a, b) =>
        a.from.stage - b.from.stage ||
        a.from.row - b.from.row ||
        a.from.slot - b.from.slot ||
        a.to.row - b.to.row ||
        a.to.slot - b.to.slot,
    )
    .map(({ from, to, says, over }) => ({ from: from.part.name.trim(), to: to.part.name.trim(), says, over }))
  const columns = kit.number("{sizing.stageLayout.poster.steps}")
  const said = ordered.map(({ says, over }) => ({ says, over, words: says.trim() }))
  const { height: stepsHeight } = stepsPanel(said, { ...room, columns }, kit, split, sizes)
  const roomHeight = room.h - stepsHeight - gap
  const inset = kit.number("{sizing.stageLayout.inset}")
  const ownInset = kit.number("{part.boundary.zone.inset}")
  const least = kit.number("{sizing.stageLayout.poster.rowGap}")
  const most = kit.number("{sizing.stageLayout.rowGap}")
  const gutter = kit.number("{sizing.stageLayout.gutter}")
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
  const cardRows = cardRowsOf(parts, cardWidth - 2 * pad, kit, sizes)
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
  const tallest = stacked(least) + (loops ? sizes.badgeSide + 2 * gap : 0)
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
  const height = columnHeight + (loops ? sizes.badgeSide + 2 * gap : 0)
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
        { part: cell.part, look: lookOf(cardStyle(cell.part)), pad, rows: cardRows },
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
    { ...room, y: room.y + offset + height + gap, h: stepsHeight, columns, heading: stepsHeading },
    kit,
    split,
    sizes,
  )
  const steps =
    key === undefined
      ? panel
      : { ...panel, children: [...panel.children, key({ x: 0, y: 0, w: room.w, h: sizes.badgeSide })] }
  const { arrows, lanes } = routeLinks(
    {
      links: ordered,
      cards,
      boundaries,
      headings,
      room: { x: 0, y: 0, w: systemWidth, h: height },
      keepClear: boundaries.map(({ at }) => at),
      numberOf: (link) => ordered.indexOf(link) + 1,
      keyFor,
      refuse,
    },
    kit,
    sizes,
  )
  const laneNames = namedRows
    ? rowNames.map((name, row) =>
        kit.part(
          "label",
          { name: `Lane ${String(row + 1)}`, text: name, size: "small", weight: "bold", alignV: "center" },
          { ...place({ x: 0, y: starts[row]!, w: rowHeading - least, h: cardHeight }), absolute: true },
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
      children: [...columnFrames, ...laneNames, ...arrows],
    },
    steps,
    lanes,
  }
}

import { BlockPropertyError, keysOf } from "../../block-props.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame, rowFrame } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import { fixedFacts } from "../../fixed-facts.js"
import { linkKey } from "../labels/card-labels.js"
import { stepZoneLayout } from "./step-zone-layout.js"
import { keysFor, type Zone, type ZoneLink, type ZonePart, type ZoneStep } from "../zones/zone-layout.js"
import type { LaneAnchor } from "../zones/zone-links.js"

type Refuse = (field: string, note: string) => never
type System = {
  readonly parts: readonly ZonePart[]
  readonly zones: readonly Zone[]
  readonly links: readonly ZoneLink[]
}
type Step = ZoneStep & { readonly label?: string }
const box = (w: number, h: number, x = 0, y = 0) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const
const hopId = (from: string, to: string) => JSON.stringify([from, to])

export const refusal =
  (name: string): Refuse =>
  (field, note) => {
    throw new BlockPropertyError(field, `${name}: ${note}`)
  }

export function checkStepInput(raw: unknown, refuse: Refuse, advice: string) {
  if (
    typeof raw === "object" &&
    raw !== null &&
    ("parts" in raw || "zones" in raw || "links" in raw || "tokens" in raw) &&
    !("steps" in raw)
  )
    refuse("steps", advice)
}

export function checkSteps(steps: readonly ZoneStep[], links: readonly ZoneLink[], refuse: Refuse, advice: string) {
  if (steps.length === 0) refuse("steps", `give at least one numbered step. ${advice}`)
  const joined = new Set(links.map(({ from, to }) => hopId(from, to)))
  for (const [at, { from, to, does }] of steps.entries()) {
    const step = `step ${String(at + 1)}`
    if (does.trim() === "") refuse("steps", `${step} needs a short action in does`)
    if (!joined.has(hopId(from, to))) refuse("steps", `${step} names ${from} to ${to}, which no link joins. ${advice}`)
  }
}

function badge(kit: Kit, number: number) {
  return kit.part("marker-number", {
    name: `Route step ${String(number)}`,
    number,
    treatment: "badge",
    emphasis: "emphasised",
  })
}

function badges(kit: Kit, numbers: readonly number[], width: number, x = 0, y = 0): LayoutFrame {
  const side = kit.number("{part.marker-number.size}")
  const gap = kit.number("{space.050}")
  const across = Math.max(1, Math.min(numbers.length, Math.floor((width + gap) / (side + gap))))
  const rows = Math.ceil(numbers.length / across)
  const h = rows * side + (rows - 1) * gap
  return rowFrame(
    `Route marks ${String(numbers[0])}`,
    { box: box(width, h, x, y), sizing: fixed, wrap: true, gap, align: "top-center" },
    numbers.map((number) => badge(kit, number)),
  )
}

function routeKey(kit: Kit, boundary: string, background: boolean, local: boolean) {
  return kit.part(
    "legend",
    {
      name: "Route key",
      sampleSize: "diagram",
      entries: [
        { part: "arrow", props: { emphasis: "emphasised" }, words: "Numbered route" },
        ...(background ? [{ part: "arrow", props: { emphasis: "muted" }, words: "Background link" }] : []),
        ...(local ? [{ part: "text", key: "Local step", words: "Badge under a card means a check at that card" }] : []),
        { part: "swatch", props: { mark: "group" }, words: boundary },
      ],
    },
    { sizing: { w: "fill", h: "hug" } },
  )
}

type Spot = { readonly x: number; readonly y: number }

type Segment = readonly [Spot, Spot]
type Area = Spot & { readonly w: number; readonly h: number }
const segmentsOf = (path: readonly Spot[]): readonly Segment[] => path.slice(1).map((to, at) => [path[at]!, to])
const lengthOf = ([a, b]: Segment) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
const crosses = ([a, b]: Segment, { x, y, w, h }: Area) =>
  Math.max(Math.min(a.x, b.x), x) <= Math.min(Math.max(a.x, b.x), x + w) &&
  Math.max(Math.min(a.y, b.y), y) <= Math.min(Math.max(a.y, b.y), y + h)
const meets = (one: Area, two: Area) =>
  one.x < two.x + two.w && two.x < one.x + one.w && one.y < two.y + two.h && two.y < one.y + one.h

function onLine(
  { path }: LaneAnchor,
  {
    wide,
    side,
    clear,
    shares,
  }: { readonly wide: number; readonly side: number; readonly clear: number; readonly shares: readonly number[] },
  others: readonly Segment[],
  taken: readonly Area[],
): Area {
  const room = ([a, b]: Segment) => lengthOf([a, b]) - (a.x === b.x ? side : wide) - 2 * clear
  const spots = segmentsOf(path)
    .filter((segment) => room(segment) >= 0)
    .toSorted((one, two) => lengthOf(two) - lengthOf(one))
    .flatMap(([a, b]) =>
      shares.map((share) => {
        const shift = (share - 1 / 2) * room([a, b])
        const unit = { x: Math.sign(b.x - a.x), y: Math.sign(b.y - a.y) }
        return {
          x: (a.x + b.x - wide) / 2 + unit.x * shift,
          y: (a.y + b.y - side) / 2 + unit.y * shift,
          w: wide,
          h: side,
        }
      }),
    )
  const [a, b] = segmentsOf(path).toSorted((one, two) => lengthOf(two) - lengthOf(one))[0]!
  const fallback = { x: (a.x + b.x - wide) / 2, y: (a.y + b.y - side) / 2, w: wide, h: side }
  return (
    spots.find(
      (spot) => !others.some((segment) => crosses(segment, spot)) && !taken.some((area) => meets(area, spot)),
    ) ?? fallback
  )
}

export function stepRoute(
  {
    parts,
    zones,
    links,
    steps,
    title,
    caption,
    boundary,
    tokenKey = [],
    limits,
    gap,
    refuse,
  }: System & {
    readonly steps: readonly Step[]
    readonly title: string
    readonly caption: string
    readonly boundary: string
    readonly tokenKey?: readonly string[]
    readonly limits: { readonly most: number; readonly across: number }
    readonly gap: number
    readonly refuse: Refuse
  },
  kit: Kit,
): LayoutFrame {
  const layers = [...new Set(parts.map(({ layer }) => layer.trim()))]
  const key = keysFor(parts, layers, zones)
  const numbers = new Map<string, number[]>()
  const local = new Map<string, number[]>()
  for (const [at, { from, to }] of steps.entries()) {
    const self = from === to
    const group = self ? local : numbers
    const name = self ? key(from) : hopId(from, to)
    group.set(name, [...(group.get(name) ?? []), at + 1])
  }
  const withIcons = kit.icons !== "none"
  const laidWith = (card: number, between: number) =>
    stepZoneLayout(
      {
        parts,
        zones: withIcons ? zones : zones.map((zone) => ({ ...zone, icon: "" })),
        links,
        limits,
        routeLook: {
          spacing: { card, gap: between },
          local: new Map([...local].map(([name, marks]) => [name, [badges(kit, marks, card)]])),
          link: ({ from, to, over, says }) => ({
            active: numbers.has(hopId(from, to)),
            label: numbers.has(hopId(from, to)) ? "" : says?.trim() ? linkKey(says, over) : over.trim(),
          }),
        },
        refuse,
      },
      kit,
    )
  const card = kit.number("{sizing.serviceCard.w}")
  const body = kit.number("{layout.region.body.w}")
  const natural = laidWith(card, gap)
  const spare = body - natural.width
  const gaps = layers.length - 1
  const fixedWidth = natural.width - layers.length * card - gaps * gap
  const room = body - fixedWidth
  const roomy = kit.number("{sizing.stepRoute.gap.roomy}")
  const shrunkCard = Math.min(
    card,
    Math.max(kit.number("{sizing.stepRoute.card.least}"), (room - gaps * roomy) / layers.length),
  )
  const shrunkGap =
    gaps === 0 ? gap : Math.max(kit.number("{sizing.stepRoute.gap.least}"), (room - layers.length * shrunkCard) / gaps)
  const { child, width, anchors } = spare >= 0 ? natural : laidWith(Math.floor(shrunkCard), Math.floor(shrunkGap))
  const side = kit.number("{part.marker-number.size}")
  const shares = [
    fixedFacts.half,
    ...["third", "twoThirds", "quarter", "threeQuarters"].map((name) =>
      kit.number(`{layout.zonePoster.badge.${name}}`),
    ),
    0,
    1,
  ]
  const taken: Area[] = []
  const marks = links.flatMap(({ from, to }) => {
    const numbered = numbers.get(hopId(from, to))
    const name = `${key(from)} to ${key(to)}`
    const anchor = anchors.get(name)
    if (numbered === undefined || anchor === undefined) return []
    const wide = numbered.length * side + (numbered.length - 1) * kit.number("{space.050}")
    const others = [...anchors].flatMap(([other, { path }]) => (other === name ? [] : segmentsOf(path)))
    const spot = onLine(anchor, { wide, side, clear: kit.number("{space.100}"), shares }, others, taken)
    taken.push(spot)
    const group = badges(kit, numbered, wide)
    return [{ ...group, props: { ...group.props, absolute: true, box: box(wide, side, spot.x, spot.y) } }]
  })
  const word = (name: string, text: string) => kit.part("label", { name, text, size: "caption" })
  const compact = steps.length >= kit.number("{sizing.stepRoute.compactSteps}")
  const columnCount = kit.number(compact ? "{sizing.stepRoute.compactColumns}" : "{sizing.stepRoute.columns}")
  const grid = (name: string, columns: number, children: readonly Child[]): LayoutFrame =>
    gridFrame(
      name,
      {
        sizing: { w: "fill", h: "hug" },
        columns: Array.from({ length: columns }, () => ({ fr: 1 })),
        rows: Array.from({ length: Math.ceil(children.length / columns) }, () => "hug"),
        gap: kit.space(compact ? "{space.100}" : "{space.150}"),
      },
      children.map((child, at) => ({
        ...child,
        props: { ...child.props, cell: { col: at % columns, row: Math.floor(at / columns) } },
      })),
    )
  const stepKeys = keysOf(steps.map(({ from, to, does, label }) => JSON.stringify([from, to, does, label])))
  const overOf = (from: string, to: string) =>
    links.find((link) => link.from === from && link.to === to)?.over.trim() ?? ""
  const oneLine = kit.labelSize("1", "caption").h
  const readingWidth = Math.max(width, kit.number("{sizing.stepRoute.readingWidth}"))
  const columnsAt = (columns: number) =>
    (readingWidth - (columns - 1) * kit.number(compact ? "{space.100}" : "{space.150}")) / columns
  const shownWidth = columnsAt(Math.min(steps.length, columnCount))
  const tall = (text: string, room = shownWidth) => kit.labelSize(text, "caption", room).h
  const stepTexts = steps.map(({ from, to, does, label }, at) => {
    const over = from === to ? "" : overOf(from, to)
    const write = (told: string) =>
      label === undefined ? `**${String(at + 1)}.** ${told}` : `**${String(at + 1)}. ${label}**\n${told}`
    const plain = write(does)
    const told = over === "" ? plain : write(`${does}\u00a0·\u00a0${over}`)
    return tall(told) <= tall(plain) ? told : plain
  })
  const stepWords = stepTexts.map((text, at) => ({ ...word(`Step ${String(at + 1)}`, text), key: stepKeys[at]! }))
  const keyWords = tokenKey.map((text, at) => word(`Credential ${String(at + 1)}`, text))
  const across = steps.length
  const inOneRow =
    across <= kit.number("{sizing.stepRoute.compactColumns}") &&
    stepTexts.every((text) => tall(text, columnsAt(across)) <= oneLine)
  const stepColumns = inOneRow ? across : Math.min(steps.length, columnCount)
  const display: LayoutFrame = columnFrame(
    "Scenario",
    {
      box: box(readingWidth, 0),
      sizing: { w: "fixed", h: "hug" },
      gap: kit.space(compact ? "{space.025}" : "{space.050}"),
      align: "top-center",
    },
    [
      kit.part("header", { name: "Finding", text: title, size: "smaller" }),
      word("Scope", caption),
      { ...child, children: [...child.children, ...marks] },
      grid("Steps in order", stepColumns, stepWords),
      ...(keyWords.length === 0
        ? []
        : [grid("Token key", Math.min(keyWords.length, kit.number("{sizing.stepRoute.columns}")), keyWords)]),
      routeKey(kit, boundary, numbers.size < links.length, local.size > 0),
    ],
  )
  return columnFrame(
    "Numbered topology",
    {
      box: { ...box(0, 0), w: "{layout.region.body.w}", h: "{layout.region.body.h}" },
      sizing: { ...fixed, minW: readingWidth },
      align: "center-center",
    },
    [display],
  )
}

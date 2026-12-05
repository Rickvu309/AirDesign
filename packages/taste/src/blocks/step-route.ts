import { BlockPropertyError, keysOf } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { stepZoneLayout } from "./step-zone-layout.js"
import { keysFor, type Zone, type ZoneLink, type ZonePart, type ZoneStep } from "./zone-layout.js"

type Refuse = (field: string, note: string) => never
type System = {
  readonly parts: readonly ZonePart[]
  readonly zones: readonly Zone[]
  readonly links: readonly ZoneLink[]
}
type Step = ZoneStep & { readonly label?: string }

const flat = { t: 0, r: 0, b: 0, l: 0 }
const box = (w: number, h: number, x = 0, y = 0) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const
const linkKey = (from: string, to: string) => JSON.stringify([from, to])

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
  const joined = new Set(links.map(({ from, to }) => linkKey(from, to)))
  for (const [at, { from, to, does }] of steps.entries()) {
    const step = `step ${String(at + 1)}`
    if (does.trim() === "") refuse("steps", `${step} needs a short action in does`)
    if (!joined.has(linkKey(from, to)))
      refuse("steps", `${step} names ${from} to ${to}, which no link joins. ${advice}`)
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
  return {
    type: "frame",
    name: `Route marks ${String(numbers[0])}`,
    props: {
      box: box(width, h, x, y),
      sizing: fixed,
      layout: { mode: "row", wrap: true, gap, padding: flat, align: "top-center" },
    },
    children: numbers.map((number) => badge(kit, number)),
  }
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
    const name = self ? key(from) : linkKey(from, to)
    group.set(name, [...(group.get(name) ?? []), at + 1])
  }
  const card = kit.number("{sizing.serviceCard.w}")
  const withIcons = kit.icons !== "none"
  const { child, width, anchors } = stepZoneLayout(
    {
      parts: withIcons ? parts : parts.map((part) => ({ ...part, icon: "" })),
      zones: withIcons ? zones : zones.map((zone) => ({ ...zone, icon: "" })),
      links,
      limits,
      routeLook: {
        spacing: { card, gap },
        local: new Map([...local].map(([name, marks]) => [name, [badges(kit, marks, card)]])),
        link: ({ from, to, over, says }) => ({
          active: numbers.has(linkKey(from, to)),
          label: says?.trim() ? `${says.trim()} · ${over.trim()}` : over.trim(),
        }),
      },
      refuse,
    },
    kit,
  )
  const marks = links.flatMap(({ from, to, over }) => {
    const numbered = numbers.get(linkKey(from, to))
    const anchor = anchors.get(`${key(from)} to ${key(to)}`)
    if (numbered === undefined || anchor === undefined) return []
    const side = kit.number("{part.marker-number.size}")
    const clear = kit.labelSize(over, "caption").h + kit.number("{space.100}")
    const wide = Math.max(side, anchor.right - anchor.left)
    const group = badges(kit, numbered, wide)
    const h = Number(typeof group.props?.box === "object" ? group.props.box.h : 0)
    const x = (anchor.left + anchor.right - wide) / 2
    const y = anchor.lower ? anchor.y + clear : Math.max(0, anchor.y - h - clear)
    return [{ ...group, props: { ...group.props, absolute: true, box: box(wide, h, x, y) } }]
  })
  const word = (name: string, text: string) => kit.part("label", { name, text, size: "caption" })
  const compact = steps.length >= kit.number("{sizing.stepRoute.compactSteps}")
  const columnCount = kit.number(compact ? "{sizing.stepRoute.compactColumns}" : "{sizing.stepRoute.columns}")
  const grid = (name: string, columns: number, children: readonly Child[]): LayoutFrame => ({
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "grid",
        columns: Array.from({ length: columns }, () => ({ fr: 1 })),
        rows: Array.from({ length: Math.ceil(children.length / columns) }, () => "hug"),
        gap: compact ? "{space.100}" : "{space.150}",
        padding: flat,
      },
    },
    children: children.map((child, at) => ({
      ...child,
      props: { ...child.props, cell: { col: at % columns, row: Math.floor(at / columns) } },
    })),
  })
  const stepKeys = keysOf(steps.map(({ from, to, does, label }) => JSON.stringify([from, to, does, label])))
  const stepWords = steps.map(({ does, label }, at) => {
    const name = `Step ${String(at + 1)}`
    const text = label === undefined ? `**${String(at + 1)}.** ${does}` : `**${String(at + 1)}. ${label}**\n${does}`
    return { ...word(name, text), key: stepKeys[at]! }
  })
  const keyWords = tokenKey.map((text, at) => word(`Credential ${String(at + 1)}`, text))
  const readingWidth = Math.max(width, kit.number("{sizing.stepRoute.readingWidth}"))
  const display: LayoutFrame = {
    type: "frame",
    name: "Scenario",
    props: {
      box: box(readingWidth, 0),
      sizing: { w: "fixed", h: "hug" },
      layout: {
        mode: "column",
        gap: compact ? "{space.025}" : "{space.050}",
        padding: flat,
        align: "top-center",
      },
    },
    children: [
      kit.part("header", { name: "Finding", text: title, size: "smaller" }),
      word("Scope", caption),
      { ...child, children: [...child.children, ...marks] },
      grid("Steps in order", Math.min(steps.length, columnCount), stepWords),
      ...(keyWords.length === 0
        ? []
        : [grid("Token key", Math.min(keyWords.length, kit.number("{sizing.stepRoute.columns}")), keyWords)]),
      routeKey(kit, boundary, numbers.size < links.length, local.size > 0),
    ],
  }
  return {
    type: "frame",
    name: "Numbered topology",
    props: {
      box: { ...box(0, 0), w: "{layout.region.body.w}", h: "{layout.region.body.h}" },
      sizing: { ...fixed, minW: readingWidth },
      layout: { mode: "column", gap: 0, padding: flat, align: "center-center" },
    },
    children: [display],
  }
}

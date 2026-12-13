import { type Child, counts, drawBlock, type LayoutFrame, quote } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { functionalSymbol, serviceFootprint, serviceMark, serviceSizes } from "../../../families/flows/index.js"
import { keysFor, type Zone, type ZoneLink, type ZonePart } from "../../../families/zones/index.js"

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Step = { readonly from: string; readonly to: string; readonly does: string; readonly label: string }
type Refuse = (field: string, note: string) => never

const ink = counts({ lifeline: 0.35 })
const box = ({ x, y, w, h }: Rect) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const

const together = (text: string) => text.trim().replace(/ (\S+)$/u, "\u00a0$1")

function rule(name: string, from: { x: number; y: number }, to: { x: number; y: number }, opacity: number) {
  return drawBlock({
    type: "shape",
    name,
    props: {
      box: box({
        x: Math.min(from.x, to.x),
        y: Math.min(from.y, to.y),
        w: Math.abs(to.x - from.x),
        h: Math.abs(to.y - from.y),
      }),
      sizing: fixed,
      geometry: { kind: "line", start: from, end: to, route: "straight", arrows: ["none", "none"] },
      fills: [],
      strokes: [{ kind: "solid", color: { var: "text2" }, opacity }],
      stroke: { weight: "{stroke.thin}", align: "center", dash: "solid" },
    },
  })
}

function stem(name: string, x: number, top: number, bottom: number, half: number): readonly Child[] {
  const [left, right] = [x - half, x + half]
  return [
    rule(`${name} left`, { x: left, y: top }, { x: left, y: bottom }, 1),
    rule(`${name} right`, { x: right, y: top }, { x: right, y: bottom }, 1),
    rule(`${name} foot`, { x: left, y: bottom }, { x: right, y: bottom }, 1),
  ]
}

export function tokenRoute(
  {
    parts,
    zones,
    links,
    steps,
    lit: evidence,
    title,
    caption,
    refuse,
    room = {},
  }: {
    readonly parts: readonly ZonePart[]
    readonly zones: readonly Zone[]
    readonly links: readonly ZoneLink[]
    readonly steps: readonly Step[]
    readonly lit: ReadonlySet<number>
    readonly title: string
    readonly caption: string
    readonly refuse: Refuse
    readonly room?: { readonly w?: number | undefined; readonly h?: number | undefined }
  },
  given: Kit,
): LayoutFrame {
  const kit = given
  const tiled = Object.assign(Object.create(given) as Kit, {
    number: (reference: `{${string}}`) => given.number(reference === "{sizing.rows.tile}" ? "{size.72}" : reference),
  })
  const width = room.w ?? kit.number("{layout.region.body.w}")
  const height = room.h ?? kit.number("{layout.region.body.h}")
  const key = keysFor(parts, [], zones)
  const order = zones.map(({ name }) => name.trim())
  const ranked = parts.toSorted((a, b) => order.indexOf(a.layer.trim()) - order.indexOf(b.layer.trim()))
  const tile = serviceSizes(tiled).tile
  const shown = (part: ZonePart) => ({
    name: part.name,
    role: [part.does.trim(), part.technology.trim()].filter(Boolean).join(", "),
    technology: "",
  })
  const gap = kit.number("{space.300}")
  const titleH = kit.labelSize(`**${title}**`, "body", width).h
  const captionH = kit.labelSize(caption, "caption", width).h
  const label = kit.labelSize("Ag", "label").h
  const fenceTop = titleH + captionH + kit.number("{space.200}")
  const top = fenceTop + label
  const pad = kit.number("{space.300}")
  const natural = ranked.map((part) => serviceFootprint(shown(part), tiled).w + kit.number("{space.100}"))
  const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
  const even = (width - tile) / Math.max(1, ranked.length - 1)
  const cardGap = Math.min(
    kit.number("{sizing.authFlow.cardGap}"),
    (width - sum(natural)) / Math.max(1, ranked.length - 1),
  )
  const circle = kit.number("{part.marker-number.size}")
  const head = kit.number("{space.150}") + kit.number("{space.300}")
  const rank = new Map(ranked.map(({ name }, at) => [name.trim(), at]))
  const stepRoom = (text: string) => kit.labelSize(text, "caption").w + circle / 2 + pad + head
  const needs = ranked.slice(1).map((_, at) =>
    Math.max(
      0,
      ...steps
        .filter(({ from, to }) => Math.min(rank.get(from.trim()) ?? -1, rank.get(to.trim()) ?? -1) === at)
        .filter(({ from, to }) => Math.abs((rank.get(from.trim()) ?? 0) - (rank.get(to.trim()) ?? 0)) === 1)
        .map(({ label, does }) => Math.max(stepRoom(`**${label.trim()}**`), stepRoom(together(does)))),
    ),
  )
  const paired = ranked
    .slice(1)
    .map((_, at) =>
      Math.max(
        needs[at]!,
        at === ranked.length - 2 ? natural[at]! + natural[at + 1]! - tile + cardGap : natural[at]! + cardGap,
      ),
    )
  const spacing = cardGap >= pad && tile + sum(paired) <= width ? paired : paired.map(() => even)
  const inset = (width - tile - sum(spacing)) / 2
  const finish = width - inset
  const indexOf = new Map(ranked.map(({ name }, at) => [name.trim(), at]))
  const centre = new Map(ranked.map(({ name }, at) => [name.trim(), inset + tile / 2 + sum(spacing.slice(0, at))]))
  const after = (name: string) => spacing[indexOf.get(name.trim())!]
  const before = (name: string) => spacing[indexOf.get(name.trim())! - 1]
  const roomOf = (at: number) => spacing[at] ?? spacing[at - 1] ?? width - tile
  const facing = even + tile - pad
  const crowded =
    spacing !== paired &&
    ranked.length > kit.number("{sizing.authFlow.crowdedParts}") &&
    natural.at(-1)! + natural.at(-2)! > facing
  const marks = ranked.map((part, at) => {
    const said = crowded ? { ...shown(part), short: true } : shown(part)
    const w = Math.min(natural[at]!, crowded && at >= ranked.length - 2 ? facing / 2 : roomOf(at) - pad)
    const size = serviceFootprint(said, tiled, w - tile - serviceSizes(tiled).gap)
    const flip = part === ranked.at(-1) && ranked.length > 1
    const x = centre.get(part.name.trim())! + (flip ? tile / 2 - w : -tile / 2)
    return { part, said, flip, rect: { x, y: top + gap / 2, w, h: size.h } }
  })
  const headH = Math.max(...marks.map(({ rect }) => rect.h))
  const lane = top + gap / 2 + headH + gap / 2
  const bottom = height
  const pitch = (bottom - lane) / Math.max(1, steps.length)
  const lineH = kit.labelSize("Ag", "caption").h
  const near = kit.number("{space.050}")
  if (pitch < 2 * (lineH + near))
    refuse("steps", `use up to ${String(Math.floor((bottom - lane) / (2 * (lineH + near))))} steps on one slide`)
  for (const [at, { from, to }] of steps.entries())
    for (const end of [from, to])
      if (!centre.has(end.trim())) refuse("steps", `step ${String(at + 1)} names ${quote(end)}, which is not in parts`)
  const reaches = steps.map(({ from, to }) => {
    const [one, two] = [centre.get(from.trim())!, centre.get(to.trim())!]
    const wide = one === two ? Math.max(after(from) ?? 0, before(from) ?? 0) : circle / 2
    return { low: Math.min(one, two) - wide, high: Math.max(one, two) + wide }
  })
  const freeRows = (at: number, left: number, right: number) => {
    const next = reaches.findIndex(({ low, high }, later) => later > at && low < right && high > left)
    return Math.max(1, next === -1 ? steps.length - at - 1 / 2 : next - at)
  }
  const routes: Child[] = []
  const said = (
    name: string,
    text: string,
    rect: Rect,
    color: "accent1" | "text" | "text2",
    alignV: "top" | "bottom",
    align: "left" | "right",
  ) =>
    drawBlock({
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        box: box(rect),
        sizing: fixed,
        text: {
          chars: text,
          spans: [{ end: text.length, color: { var: color }, ...(color === "text2" ? {} : { bold: true }) }],
          paras: [align === "left" ? {} : { align }],
          style: "caption",
          resize: "fixed",
          alignV,
          wrap: "words",
        },
      },
    })
  for (const [at, { from, to, does, label: action }] of steps.entries()) {
    const number = at + 1
    const y = lane + pitch * (at + 1 / 2)
    const start = centre.get(from.trim())!
    const end = centre.get(to.trim())!
    const name = `Step ${String(number)}`
    const self = from.trim() === to.trim()
    const sign = Math.sign(end - start) || 1
    const ringX = start
    const leftward = self && after(from) === undefined
    const left = self
      ? leftward
        ? Math.max(inset, start - (before(from) ?? width) + pad)
        : start + circle / 2 + pad
      : Math.min(start, end) + (sign > 0 ? circle / 2 + pad : head)
    const right = self
      ? leftward
        ? start - circle / 2 - pad
        : Math.min(finish, start + (after(from) ?? width)) - pad
      : Math.max(start, end) - (sign < 0 ? circle / 2 + pad : head)
    const room = right - left
    const below = pitch * freeRows(at, left, right) - 2 * near - lineH
    const detailH = kit.labelSize(together(does), "caption", room).h
    if (kit.labelSize(`**${action.trim()}**`, "caption").w > room || detailH > below)
      refuse("steps", `shorten step ${String(number)} so ${quote(together(does))} fits beside its arrow`)
    if (!self)
      routes.push(
        drawBlock({
          type: "shape",
          name: `${name} route`,
          props: {
            box: box({ x: Math.min(start, end), y, w: Math.abs(end - start), h: 0 }),
            sizing: fixed,
            geometry: {
              kind: "line",
              start: { x: start, y },
              end: { x: end - sign * kit.number("{space.150}"), y },
              route: "straight",
              arrows: ["none", "triangle"],
            },
            fills: [],
            strokes: [{ kind: "solid", color: { var: evidence.has(at) ? "accent1" : "text2" } }],
            stroke: {
              weight: evidence.has(at)
                ? kit.number("{sizing.rows.litWeight}")
                : kit.number("{sizing.rows.contextWeight}"),
              align: "center",
              dash: "solid",
            },
          },
        }),
      )
    const align = leftward ? "right" : "left"
    routes.push(
      said(
        `${name} action`,
        action.trim(),
        { x: left, y: y - near - lineH, w: room, h: lineH },
        evidence.has(at) ? "accent1" : "text",
        "bottom",
        align,
      ),
    )
    if (does.trim() !== "")
      routes.push(
        said(`${name} detail`, together(does), { x: left, y: y + near, w: room, h: detailH }, "text2", "top", align),
      )
    routes.push(
      kit.part(
        "marker-number",
        { name: `${name} number`, number, emphasis: evidence.has(at) ? "emphasised" : "default" },
        { box: box({ x: ringX - circle / 2, y: y - circle / 2, w: circle, h: circle }), sizing: fixed },
      ),
    )
  }
  const lit = new Set(steps.flatMap(({ from, to }) => [from.trim(), to.trim()]))
  const reach = kit.number("{space.100}")
  const spans = zones.flatMap((zone) => {
    const held = marks.filter(({ part }) => part.layer.trim() === zone.name.trim())
    if (held.length === 0) return []
    const low = Math.min(...held.map(({ rect }) => rect.x))
    const high = Math.max(...held.map(({ rect }) => rect.x + rect.w))
    return [{ zone, held, low, high }]
  })
  const heads = spans.flatMap(({ zone, held, low, high }, at) => {
    const before = spans[at - 1]
    const after = spans[at + 1]
    const left = Math.max(0, low - reach, before === undefined ? 0 : (before.high + low) / 2 + reach / 2)
    const right = Math.min(width, high + reach, after === undefined ? width : (high + after.low) / 2 - reach / 2)
    const y = top + kit.number("{space.075}")
    const h = headH + gap / 2
    return [
      drawBlock({
        type: "frame",
        name: `${key(zone.name)} boundary`,
        props: {
          box: box({ x: left, y, w: right - left, h }),
          sizing: fixed,
          layout: { mode: "none" },
          fills: [],
          strokes: [{ kind: "solid", color: { var: "text2" } }],
          stroke: { weight: "{stroke.thin}", align: "center", dash: "solid" },
        },
        children: held.map(({ part, said, flip, rect }) =>
          serviceMark(
            {
              name: key(part.name),
              words: said,
              icon: functionalSymbol(part.icon ?? "", part.type, part.name, part.technology, part.does),
              look: lit.has(part.name.trim()) ? "path" : "plain",
              rect: { ...rect, x: rect.x - left, y: rect.y - y },
              flip,
            },
            tiled,
          ),
        ),
      }),
      ...held.flatMap(({ part }) =>
        stem(
          `${key(part.name)} domain`,
          centre.get(part.name.trim())!,
          y + h,
          bottom,
          circle / 2 + kit.number("{space.100}"),
        ),
      ),
    ]
  })
  const lifelines = ranked.map(({ name }) =>
    rule(
      `${key(name)} lifeline`,
      { x: centre.get(name.trim())!, y: top + gap / 2 + tile },
      { x: centre.get(name.trim())!, y: bottom },
      ink.lifeline,
    ),
  )
  const fences = zones.flatMap((zone) => {
    const members = ranked.filter(({ layer }) => layer.trim() === zone.name.trim())
    if (members.length === 0) return []
    const last = members.includes(ranked.at(-1)!) && ranked.length > 1
    const first = Math.min(...members.map(({ name }) => centre.get(name.trim())!)) - tile / 2
    const tail = members.at(-1)!.name
    const left = last && members.length === 1 ? finish - (spacing.at(-1) ?? width) + pad : first
    const right = last ? finish : centre.get(tail.trim())! + (after(tail) ?? width) - pad
    return [
      kit.part(
        "label",
        {
          name: key(zone.name),
          text: zone.name.trim(),
          size: "small",
          align: last && members.length === 1 ? "right" : "left",
          emphasis: "muted",
        },
        { box: box({ x: left, y: fenceTop, w: right - left, h: label }), sizing: fixed },
      ),
    ]
  })
  if (links.length === 0) refuse("links", "link the participants that exchange tokens")
  return {
    type: "frame",
    name: "Token route",
    props: { box: box({ x: 0, y: 0, w: width, h: height }), sizing: fixed, layout: { mode: "none" } },
    children: [
      kit.part(
        "header",
        { name: "Finding", text: title, size: "small" },
        { box: box({ x: 0, y: 0, w: width, h: titleH }), sizing: fixed },
      ),
      kit.part(
        "label",
        { name: "Scope", text: caption, size: "caption", emphasis: "muted" },
        { box: box({ x: 0, y: titleH, w: width, h: captionH }), sizing: fixed },
      ),
      ...fences,
      ...lifelines,
      ...heads,
      ...routes,
    ],
  }
}

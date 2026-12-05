import { textFromMarkdown } from "@airdesign/doom"
import { counts } from "../block-props.js"
import { drawBlock, type Child, type LayoutFrame, type Place, type TemplateNode } from "../block-tree.js"
import { joinLastWords } from "../last-words.js"
import type { Kit } from "../parts/define-part.js"
import { posterRouter, type Rect } from "./poster-routes.js"
import type { Channel, ZoneLink } from "./zone-links.js"
import type { Member } from "./zone-column-room.js"
import type { Refuse, ZonePart } from "./zone-layout.js"

function posterSizes(kit: Kit) {
  return {
    page: { w: kit.number("{sizing.zonePoster.w}"), h: kit.number("{sizing.zonePoster.h}") },
    cardWidth: kit.number("{sizing.zonePoster.card.w}"),
    cardHeight: kit.number("{sizing.zonePoster.card.h}"),
    stepsWidth: kit.number("{sizing.zonePoster.steps.w}"),
    iconSide: kit.number("{sizing.zonePoster.icon}"),
    badgeSide: kit.number("{sizing.zonePoster.badge}"),
    gap: kit.number("{layout.zonePoster.gap}"),
    inset: kit.number("{layout.zonePoster.inset}"),
    heading: kit.number("{layout.zonePoster.heading}"),
    stepGutter: kit.number("{layout.zonePoster.stepGutter}"),
    stepGap: kit.number("{layout.zonePoster.stepGap}"),
    rim: kit.number("{space.025}"),
    labelInset: kit.number("{space.100}"),
    clearance: kit.number("{space.050}"),
  }
}

const routeLimit = counts({ attempts: 3 })
const black = "{color.zonePoster.badge}"
const white = "{color.zonePoster.badgeText}"
const fixed = { w: "fixed", h: "fixed" } as const
const padding = { t: 0, r: 0, b: 0, l: 0 }
const none = { mode: "none" } as const

type KeyFor = (name: string) => string
type Layout = { readonly w: number; readonly h: number; readonly nodes: readonly Tile[] }
type Sizes = ReturnType<typeof posterSizes>
type Tile = { readonly at: Rect; readonly node: PosterNode }
type PosterNode =
  | { readonly kind: "card"; readonly part: ZonePart; readonly words: string }
  | { readonly kind: "zone"; readonly name: string; readonly icon: string; readonly inner: Layout }

const place = (rect: Rect): Place => ({
  box: { ...rect, rotation: 0, flipH: false, flipV: false },
  sizing: fixed,
})
const fill = (color: typeof black | typeof white) => [{ kind: "solid", color }] as const

function text(
  name: string,
  words: string,
  at: Rect,
  look: { readonly center?: boolean; readonly color?: typeof white } = {},
) {
  const value = textFromMarkdown(words, "caption")
  const color: typeof white | { readonly var: "text" } = look.color ?? { var: "text" }
  const spans = value.spans.length === 0 ? [{ end: value.chars.length }] : value.spans
  return drawBlock({
    type: "shape",
    name,
    props: {
      ...place(at),
      geometry: { kind: "rect" },
      text: {
        ...value,
        padding,
        resize: "fixed",
        alignV: "center",
        spans: spans.map((span) => ({ ...span, size: "{size.24}", color })),
        paras: value.paras.map((para) => ({ ...para, align: look.center ? "center" : "left" })),
      },
    },
  })
}

function badge(name: string, number: number, at: Rect) {
  const label = text(name, `**${String(number)}**`, at, { color: white, center: true })
  return drawBlock({ type: "shape", name, props: { ...label.props, radius: at.w / 2, fills: fill(black) } })
}

function cardWords(part: ZonePart, kit: Kit, { cardWidth, cardHeight, inset, iconSide }: Sizes) {
  const name = `**${part.name.trim()}**`
  const job = part.does.trim()
  const icon = part.icon?.trim() ? iconSide + inset / 2 : 0
  const width = cardWidth - inset - icon
  const words = `${name}\n${job}`
  const needed = kit.labelSize(words, "caption", width).h
  if (needed <= cardHeight) return { words, height: cardHeight }
  const wrapped = `${name}\n${joinLastWords(job)}`
  return { words: wrapped, height: Math.ceil(kit.labelSize(wrapped, "caption", width).h + inset) }
}

function layOut(members: readonly Member[], parts: readonly ZonePart[], width: number, kit: Kit, sizes: Sizes): Layout {
  const { gap, inset, heading, cardWidth } = sizes
  let x = 0
  let y = 0
  let row = 0
  let w = 0
  const nodes: Tile[] = []
  const zones = members.filter(({ kind }) => kind === "zone")
  const branchWidth = Math.floor((width - gap) / 2)
  const separate = zones.length === 2 && branchWidth >= 2 * (cardWidth + 2 * (inset + inset)) + gap
  const add = (node: PosterNode, size: { readonly w: number; readonly h: number }) => {
    if (x > 0 && x + size.w > width) {
      y += row + gap
      x = 0
      row = 0
    }
    nodes.push({ at: { x, y, ...size }, node })
    w = Math.max(w, x + size.w)
    row = Math.max(row, size.h)
    x += size.w + gap
  }
  let prior: Member["kind"] | undefined
  for (const member of members) {
    if (prior !== undefined && prior !== member.kind && x > 0) {
      y += row + gap
      x = 0
      row = 0
    }
    prior = member.kind
    if (member.kind === "layer") {
      for (const part of parts.filter(({ layer }) => layer.trim() === member.name)) {
        const { words, height } = cardWords(part, kit, sizes)
        add({ kind: "card", part, words }, { w: cardWidth, h: height })
      }
      continue
    }
    const inner = layOut(member.children, parts, (separate ? branchWidth : width) - 2 * inset, kit, sizes)
    add(
      { kind: "zone", name: member.name, icon: member.icon, inner },
      {
        w: Math.max(cardWidth, inner.w + 2 * inset),
        h: inner.h + heading + 2 * inset,
      },
    )
  }
  return { w, h: y + row, nodes }
}

type Boxed = { readonly at: Rect; readonly inside: readonly string[] }

function mark(name: string, label: string, rect: Rect) {
  const packed = label.includes("/") && !label.startsWith("lucide/")
  return drawBlock({
    type: "shape",
    name,
    props: {
      ...place(rect),
      geometry: { kind: "icon", name: label.includes("/") ? label : `lucide/${label}` },
      ...(packed
        ? {}
        : {
            strokes: [{ kind: "solid", color: { var: "text2" } }],
            stroke: { weight: "{stroke.icon}", align: "center", dash: "solid" },
          }),
    },
  })
}

function compose(layout: Layout, kit: Kit, keyFor: KeyFor, { inset, heading, iconSide, clearance, labelInset }: Sizes) {
  const cards = new Map<string, Boxed>()
  const boundaries: Boxed[] = []
  const headings: Rect[] = []
  const move = (at: Rect, x: number, y: number): Rect => ({ ...at, x: at.x + x, y: at.y + y })
  const walk = (row: Layout, x: number, y: number, inside: readonly string[]): readonly Child[] =>
    row.nodes.map(({ at, node }) => {
      const area = move(at, x, y)
      if (node.kind === "card") {
        const { name, icon = "" } = node.part
        cards.set(name, { at: area, inside })
        const key = keyFor(name)
        const iconSpace = icon === "" ? 0 : iconSide + inset / 2
        return drawBlock({
          type: "frame",
          name: key,
          props: { ...place(at), layout: none, fills: [{ kind: "solid", color: { var: "background2" } }] },
          children: [
            ...(icon === ""
              ? []
              : [
                  mark(`${key} icon`, icon, {
                    x: inset / 2,
                    y: (at.h - iconSide) / 2,
                    w: iconSide,
                    h: iconSide,
                  }),
                ]),
            text(`${key} label`, node.words, {
              x: inset / 2 + iconSpace,
              y: 0,
              w: at.w - inset - iconSpace,
              h: at.h,
            }),
          ],
        })
      }
      const key = keyFor(node.name)
      const descendants = [...inside, key]
      boundaries.push({ at: area, inside: descendants })
      const iconSpace = node.icon === "" ? 0 : iconSide + inset / 2
      const ink = kit.labelSize(`**${node.name}**`, "caption")
      headings.push({
        x: area.x + inset,
        y: area.y + inset / 2,
        w: ink.w + iconSpace + labelInset,
        h: heading + clearance,
      })
      return drawBlock({
        type: "frame",
        name: key,
        props: {
          ...place(at),
          layout: none,
          strokes: [{ kind: "solid", color: { var: "text2" } }],
          stroke: { weight: "{stroke.hairline}", dash: "dash", align: "inside" },
        },
        children: [
          ...(node.icon === ""
            ? []
            : [
                mark(`${key} icon`, node.icon, {
                  x: inset,
                  y: inset,
                  w: iconSide,
                  h: iconSide,
                }),
              ]),
          text(`${key} heading`, `**${node.name}**`, {
            x: inset + iconSpace,
            y: inset / 2,
            w: at.w - 2 * inset - iconSpace,
            h: heading,
          }),
          ...walk(node.inner, area.x + inset, area.y + heading + inset, descendants).map((child) => {
            const rect = child.props?.box
            if (typeof rect !== "object" || typeof rect.x !== "number" || typeof rect.y !== "number") return child
            return drawBlock({
              ...child,
              props: { ...child.props, box: { ...rect, x: rect.x + inset, y: rect.y + heading + inset } },
            })
          }),
        ],
      })
    })
  return { drawing: walk(layout, 0, 0, []), cards, boundaries, headings }
}

function pathSteps(path: readonly string[], links: readonly ZoneLink[], refuse: Refuse) {
  return path.slice(1).map((to, index) => {
    const from = path[index]
    const link = links.find((each) => each.from === from && each.to === to)
    if (link === undefined || !link.says?.trim())
      return refuse("path", `give ${String(from)} to ${to} a step description in says`)
    return link
  })
}

function stepsPanel(steps: readonly ZoneLink[], width: number, kit: Kit, refuse: Refuse, sizes: Sizes): LayoutFrame {
  const { page, gap, badgeSide, stepsWidth, stepGutter, stepGap } = sizes
  let y = stepGutter
  const rows = steps.flatMap(({ says, over }, index): readonly Child[] => {
    const words = `${says?.trim()} · ${over.trim()}`
    const w = stepsWidth - stepGutter
    const h = Math.ceil(kit.labelSize(words, "caption", w).h)
    const top = y
    y += Math.max(badgeSide, h) + stepGap
    return [
      badge(`Step ${String(index + 1)}`, index + 1, { x: 0, y: top, w: badgeSide, h: badgeSide }),
      text(`Step ${String(index + 1)} description`, words, { x: stepGutter, y: top, w, h }),
    ]
  })
  if (y > page.h)
    refuse("path", `the step descriptions need ${String(y)} px of height and the poster has ${String(page.h)}`)
  return {
    type: "frame",
    name: "Steps",
    props: { ...place({ x: width + gap, y: 0, w: stepsWidth, h: y }), layout: none },
    children: [text("Steps heading", "**Steps**", { x: 0, y: 0, w: stepsWidth, h: badgeSide }), ...rows],
  }
}

export function posterLayout(
  {
    members,
    parts,
    links,
    path,
    keyFor,
    refuse,
  }: {
    readonly members: readonly Member[]
    readonly parts: readonly ZonePart[]
    readonly links: readonly ZoneLink[]
    readonly path: readonly string[]
    readonly keyFor: KeyFor
    readonly refuse: Refuse
  },
  kit: Kit,
): { readonly child: LayoutFrame; readonly lanes: ReadonlyMap<string, readonly Channel[]> } {
  const sizes = posterSizes(kit)
  const { page, gap, stepsWidth, badgeSide, rim, labelInset } = sizes
  const steps = pathSteps(path, links, refuse)
  const width = steps.length === 0 ? page.w : page.w - stepsWidth - gap
  const room = { x: 0, y: 0, w: width, h: page.h }
  const layout = layOut(members, parts, width, kit, sizes)
  if (layout.h > page.h)
    refuse("elements", `these zones need ${String(layout.h)} px of height and the poster has ${String(page.h)}`)
  const { drawing, cards, boundaries, headings } = compose(layout, kit, keyFor, sizes)
  const cardBoxes = [...cards.values()].map(({ at }) => at)
  const zoneBoxes = boundaries.map(({ at }) => at)
  const rims = zoneBoxes.flatMap(({ x, y, w, h }) => [
    { x, y: y - rim, w, h: 2 * rim },
    { x, y: y + h - rim, w, h: 2 * rim },
    { x: x - rim, y, w: 2 * rim, h },
    { x: x + w - rim, y, w: 2 * rim, h },
  ])
  const lanes = new Map<string, readonly Channel[]>()
  const length = ({ from, to }: ZoneLink) => {
    const start = cards.get(from)?.at
    const end = cards.get(to)?.at
    return start === undefined || end === undefined ? 0 : Math.abs(start.x - end.x) + Math.abs(start.y - end.y)
  }
  const plan = (order: readonly ZoneLink[]) => {
    const route = posterRouter([...cardBoxes, ...zoneBoxes], [...cardBoxes, ...headings, ...rims], room, kit)
    const planned = order.map((link) => {
      const { from, to, over } = link
      const start = cards.get(from) ?? refuse("links", `${from} has no card`)
      const end = cards.get(to) ?? refuse("links", `${to} has no card`)
      const number = steps.indexOf(link) + 1
      const label = number > 0 ? `**${String(number)}**` : over
      const { w, h } = kit.labelSize(label, "caption")
      const obstacles = [
        ...[...cards.values()].filter((card) => card !== start && card !== end),
        ...boundaries.filter(({ inside }) => {
          const key = inside.at(-1)
          return key === undefined || (!start.inside.includes(key) && !end.inside.includes(key))
        }),
      ].map(({ at }) => at)
      const labelSize =
        number > 0 ? { w: badgeSide, h: badgeSide } : { w: Math.ceil(w) + labelInset, h: Math.ceil(h) + rim }
      const routed = route(start.at, end.at, [...obstacles, ...headings], labelSize)
      return { link, label, number, routed }
    })
    return planned
  }
  const byLength = links.toSorted((a, b) => length(b) - length(a))
  let order = byLength
  let planned = plan(order)
  for (let attempt = 0; attempt < routeLimit.attempts; attempt += 1) {
    const failed = planned.find(({ routed }) => routed === undefined)
    if (failed === undefined) break
    order = [failed.link, ...order.filter((link) => link !== failed.link)]
    planned = plan(order)
  }
  const arrows = planned.flatMap(({ link: { from, to }, label, number, routed }) => {
    if (routed === undefined) return refuse("links", `no two-bend gutter route from ${from} to ${to}`)
    const name = `${keyFor(from)} to ${keyFor(to)}`
    const arrow = kit.part("arrow", { name, from: keyFor(from), to: keyFor(to) })
    const geometry = arrow.props?.geometry
    if (
      typeof geometry !== "object" ||
      geometry.kind !== "line" ||
      !("start" in geometry) ||
      typeof geometry.start !== "object" ||
      !("node" in geometry.start) ||
      typeof geometry.end !== "object" ||
      !("node" in geometry.end)
    )
      throw new Error("A poster link needs attached line geometry")
    lanes.set(name, routed.channels)
    const node: TemplateNode = {
      type: arrow.type,
      name,
      props: {
        ...arrow.props,
        geometry: {
          ...geometry,
          start: { ...geometry.start, site: routed.start.site, along: routed.start.along },
          end: { ...geometry.end, site: routed.end.site, along: routed.end.along },
          channels: routed.channels,
        },
      },
    }
    const mark =
      number > 0
        ? badge(`${name} step ${String(number)}`, number, routed.marker)
        : text(`${name} protocol`, label, routed.marker, { center: true })
    return [drawBlock(node), mark]
  })
  return {
    child: {
      type: "frame",
      name: "Architecture poster",
      props: { ...place({ ...room, w: page.w }), sizing: { ...fixed, minW: page.w, minH: page.h }, layout: none },
      children: [...drawing, ...arrows, ...(steps.length === 0 ? [] : [stepsPanel(steps, width, kit, refuse, sizes)])],
    },
    lanes,
  }
}

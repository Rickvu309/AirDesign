import { drawBlock, type Child, type LayoutFrame } from "../../tree/index.js"
import { joinLastWords } from "../../tree/index.js"
import { lightNode } from "../../parts/index.js"
import type { Kit } from "../../parts/index.js"
import {
  place,
  posterCard,
  posterIcon,
  posterSizes,
  posterText,
  bareCard,
  outlinedCard,
  shadedCard,
  tintedCard,
  stepsPanel,
  type PosterSizes,
} from "./poster-marks.js"
import { routeLinks, type Boxed, type Rect } from "./poster-routes.js"
import type { Band } from "./zone-bands.js"
import { type CardText, labelledWords } from "../labels/index.js"
import type { Channel, ZoneLink } from "./zone-links.js"
import type { Member } from "./zone-column-room.js"
import type { Refuse, ZonePart } from "./zone-layout.js"
import { shownName } from "./zone-node-cards.js"
import { bandedLayout, bandMarks, type Layout, type PosterNode, type Tile } from "./zone-poster-bands.js"

type KeyFor = (name: string) => string

const boundaryInk = "{opacity.zoneService.boundary}"
const fixed = { w: "fixed", h: "fixed" } as const
const none = { mode: "none" } as const

type Shape = (part: ZonePart) => { readonly words: string; readonly height: number }

function cardWords(
  part: ZonePart,
  kit: Kit,
  { cardWidth, cardHeight, inset, iconSide, iconAbove, flat }: PosterSizes,
  cards: CardText,
  above: boolean,
) {
  const marked = (part.icon?.trim() ?? "") !== ""
  const top = above && marked ? iconAbove + inset : 0
  const icon = marked && !above ? iconSide + inset / 2 : 0
  const width = cardWidth - inset - icon
  const shown = shownName(part).trim()
  const kind = cards === "labelled" && !flat ? labelledWords({ ...part, name: shown }, { kit, width }).context : ""
  const joined = joinLastWords(shown)
  const pair = joined.slice(joined.lastIndexOf(" ") + 1)
  const tall = (words: string) => kit.labelSize(`**${words}**`, "caption", width).h
  const held = kit.labelSize(`**${pair}**`, "caption").w <= width && tall(joined) <= tall(shown) ? joined : shown
  const name = kind === "" ? `**${held}**` : `${kind}\n**${held}**`
  const job = part.does.trim()
  const words = `${name}\n${job}`
  const needed = kit.labelSize(words, "caption", width).h
  if (needed + top <= cardHeight) return { words, height: cardHeight }
  const wrapped = `${name}\n${joinLastWords(job)}`
  return { words: wrapped, height: Math.ceil(kit.labelSize(wrapped, "caption", width).h + inset + top) }
}

function layOut(
  members: readonly Member[],
  parts: readonly ZonePart[],
  width: number,
  sizes: PosterSizes,
  shape: Shape,
): Layout {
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
        const { words, height } = shape(part)
        add({ kind: "card", part, words }, { w: cardWidth, h: height })
      }
      continue
    }
    const inner = layOut(member.children, parts, (separate ? branchWidth : width) - 2 * inset, sizes, shape)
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

function compose(
  layout: Layout,
  kit: Kit,
  keyFor: KeyFor,
  sizes: PosterSizes,
  shaded: readonly string[],
  above: boolean,
  tinted: ReadonlySet<string>,
) {
  const { inset, heading, iconSide, clearance, labelInset, text } = sizes
  const cards = new Map<string, Boxed>()
  const boundaries: Boxed[] = []
  const headings: Rect[] = []
  const move = (at: Rect, x: number, y: number): Rect => ({ ...at, x: at.x + x, y: at.y + y })
  const walk = (row: Layout, x: number, y: number, inside: readonly string[], onTint = false): readonly Child[] =>
    row.nodes.map(({ at, node }) => {
      const area = move(at, x, y)
      if (node.kind === "card") {
        const { name, icon = "" } = node.part
        cards.set(name, { at: area, inside })
        const key = keyFor(name)
        return posterCard(
          key,
          at,
          {
            icon,
            words: node.words,
            above,
            ...(shaded.includes(name)
              ? { look: sizes.flat ? outlinedCard : shadedCard }
              : onTint
                ? { look: sizes.flat ? bareCard : tintedCard }
                : {}),
          },
          sizes,
        )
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
          ...(tinted.has(node.name)
            ? { fills: [{ kind: "solid", color: { var: lightNode.color }, opacity: "{opacity.100}" }] }
            : {
                strokes: [{ kind: "solid", color: { var: "text2" }, ...(sizes.flat ? { opacity: boundaryInk } : {}) }],
                stroke: sizes.flat
                  ? { weight: "{stroke.thin}", dash: "solid", align: "inside" }
                  : { weight: "{stroke.hairline}", dash: "dash", align: "inside" },
              }),
        },
        children: [
          ...(node.icon === ""
            ? []
            : [
                posterIcon(`${key} icon`, node.icon, {
                  x: inset,
                  y: inset,
                  w: iconSide,
                  h: iconSide,
                }),
              ]),
          posterText(
            `${key} heading`,
            `**${node.name}**`,
            { x: inset + iconSpace, y: inset / 2, w: at.w - 2 * inset - iconSpace, h: heading },
            { size: text },
          ),
          ...walk(
            node.inner,
            area.x + inset,
            area.y + heading + inset,
            descendants,
            onTint || tinted.has(node.name),
          ).map((child) => {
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

export type PosterOptions = {
  readonly numbered?: readonly ZoneLink[]
  readonly stepColumns?: number
  readonly iconsAbove?: boolean
  readonly columnGap?: number
  readonly faded?: readonly string[]
  readonly labelsOnLine?: boolean
  readonly unlabelled?: string
}

export function posterLayout(
  {
    members,
    parts,
    bands = [],
    within = new Map(),
    links,
    path,
    emphasise = false,
    spread = false,
    keyFor,
    cards: cardText = "labelled",
    shaded = [],
    frame,
    numbered,
    stepColumns,
    iconsAbove = false,
    columnGap,
    faded = [],
    labelsOnLine = false,
    unlabelled,
    refuse,
  }: PosterOptions & {
    readonly cards?: CardText
    readonly shaded?: readonly string[]
    readonly frame?: string
    readonly members: readonly Member[]
    readonly bands?: readonly Band[]
    readonly within?: ReadonlyMap<string, string>
    readonly parts: readonly ZonePart[]
    readonly links: readonly ZoneLink[]
    readonly path: readonly string[]
    readonly emphasise?: boolean
    readonly spread?: boolean
    readonly keyFor: KeyFor
    readonly refuse: Refuse
  },
  kit: Kit,
): { readonly child: LayoutFrame; readonly lanes: ReadonlyMap<string, readonly Channel[]> } {
  const sizes = posterSizes(kit)
  const { page, gap, stepsWidth } = sizes
  const steps = numbered ?? (emphasise ? [] : pathSteps(path, links, refuse))
  const shapeOf = (part: ZonePart) => cardWords(part, kit, sizes, cardText, iconsAbove)
  const tallest = iconsAbove ? Math.max(...parts.map((part) => shapeOf(part).height)) : 0
  const shape: Shape = (part) => (iconsAbove ? { ...shapeOf(part), height: tallest } : shapeOf(part))
  const below = stepColumns !== undefined && steps.length > 0
  const width = steps.length === 0 || below ? page.w : page.w - stepsWidth - gap
  const listed = below
    ? stepsPanel(steps, { x: 0, y: 0, w: page.w, h: page.h, columns: stepColumns, titled: false }, kit, refuse, sizes)
        .height + gap
    : 0
  const room = { x: 0, y: 0, w: width, h: page.h - listed }
  const offset = frame === undefined ? { x: 0, y: 0 } : { x: sizes.inset, y: sizes.heading + sizes.inset }
  const inner = { w: room.w - 2 * offset.x, h: room.h - offset.y - offset.x }
  const banded =
    bands.length === 0 && !spread
      ? undefined
      : bandedLayout(
          {
            members,
            parts,
            bands,
            within,
            room: inner,
            shaped: shape,
            ...(columnGap === undefined ? {} : { columnGap }),
            refuse,
          },
          kit,
          sizes,
        )
  const drawn = banded?.layout ?? layOut(members, parts, inner.w, sizes, shape)
  const layout: Layout =
    frame === undefined
      ? drawn
      : {
          w: drawn.w + 2 * offset.x,
          h: drawn.h + offset.y + offset.x,
          nodes: [
            {
              at: { x: 0, y: 0, w: drawn.w + 2 * offset.x, h: drawn.h + offset.y + offset.x },
              node: { kind: "zone", name: frame, icon: "", inner: drawn },
            },
          ],
        }
  if (layout.h > room.h)
    refuse("elements", `these zones need ${String(layout.h)} px of height and the poster has ${String(room.h)}`)
  const composed = compose(layout, kit, keyFor, sizes, shaded, iconsAbove, banded?.crossed ?? new Set())
  const labelRoom =
    cardText === "labelled" ? { ...sizes, labelInset: sizes.labelInset + kit.number("{space.200}") } : sizes
  const shifted = banded && {
    placed: banded.placed.map((band) => ({ ...band, x: band.x + offset.x, y: band.y + offset.y })),
    sides: (band: Band) => banded.sides(band).map((edge) => edge + offset.x),
  }
  const marked =
    shifted && bands.length > 0 ? bandMarks(shifted.placed, shifted.sides, keyFor, kit, sizes, refuse) : undefined
  const cards = new Map(
    [...composed.cards].map(([name, { at, inside }]) => {
      const band = parts.find((part) => part.name === name)?.zone?.trim() ?? ""
      return [name, { at, inside: band === "" || marked === undefined ? inside : [...inside, keyFor(band)] }]
    }),
  )
  const drawing = [...composed.drawing, ...(marked?.marks ?? [])]
  const boundaries = [...composed.boundaries, ...(marked?.boundaries ?? [])]
  const headings = [...composed.headings, ...(marked?.headings ?? [])]
  const { arrows, lanes } = routeLinks(
    {
      links,
      cards,
      boundaries,
      headings,
      room,
      numberOf: (link) => steps.indexOf(link) + 1,
      emphasised: emphasise ? path : [],
      faded,
      labelsOnLine,
      ...(unlabelled === undefined ? {} : { unlabelled }),
      keyFor,
      refuse,
    },
    kit,
    labelRoom,
  )
  return {
    child: {
      type: "frame",
      name: "Architecture poster",
      props: { ...place({ ...room, w: page.w }), sizing: { ...fixed, minW: page.w, minH: page.h }, layout: none },
      children: [
        ...drawing,
        ...arrows,
        ...(steps.length === 0
          ? []
          : [
              stepsPanel(
                steps,
                below
                  ? { x: 0, y: layout.h + gap, w: page.w, h: page.h, columns: stepColumns, titled: false }
                  : { x: width + gap, y: 0, w: stepsWidth, h: page.h },
                kit,
                refuse,
                sizes,
              ).frame,
            ]),
      ],
    },
    lanes,
  }
}

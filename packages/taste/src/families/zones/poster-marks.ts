import { textFromMarkdown } from "@airdesign/doom"
import { drawBlock, type Child, type LayoutFrame, type Place, noPadding } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { lightNode } from "../../parts/index.js"
import type { Rect } from "./poster-routes.js"

type Ink = `{${string}}` | { readonly var: "text" | "background" }
export type BadgeColors = { readonly disc: Ink; readonly ink: Ink }
const zoneBadge: BadgeColors = { disc: "{color.zonePoster.badge}", ink: "{color.zonePoster.badgeText}" }

const posterLook = "{sizing.zoneService.posterLook}"

export const flat = (kit: Kit) => kit.number(posterLook) > 0

export const zoneLook = (kit: Kit): Kit => ({
  ...kit,
  number: (reference) => (reference === posterLook ? 1 : kit.number(reference)),
})

export function posterSizes(kit: Kit) {
  return {
    page: { w: kit.number("{sizing.zonePoster.w}"), h: kit.number("{sizing.zonePoster.h}") },
    cardWidth: kit.number("{sizing.zonePoster.card.w}"),
    cardHeight: kit.number("{sizing.zonePoster.card.h}"),
    stepsWidth: kit.number("{sizing.zonePoster.steps.w}"),
    iconSide: kit.number(flat(kit) ? "{sizing.zoneService.posterIcon}" : "{sizing.zonePoster.icon}"),
    flat: flat(kit),
    iconAbove: kit.number("{sizing.zonePoster.iconAbove}"),
    badgeSide: kit.number("{sizing.zonePoster.badge}"),
    text: kit.number("{sizing.zonePoster.text}"),
    gap: kit.number("{layout.zonePoster.gap}"),
    inset: kit.number("{layout.zonePoster.inset}"),
    heading: kit.number("{layout.zonePoster.heading}"),
    stepGutter: kit.number("{layout.zonePoster.stepGutter}"),
    stepGap: kit.number("{layout.zonePoster.stepGap}"),
    rim: kit.number("{space.025}"),
    labelInset: kit.number("{space.100}"),
    clearance: kit.number("{space.050}"),
    badgeColors: zoneBadge,
  }
}

export type PosterSizes = ReturnType<typeof posterSizes>
type Step = { readonly says?: string; readonly over: string; readonly words?: string }
type Refuse = (field: string, note: string) => never

const fixed = { w: "fixed", h: "fixed" } as const

export const place = (rect: Rect): Place => ({
  box: { ...rect, rotation: 0, flipH: false, flipV: false },
  sizing: fixed,
})

export function posterText(
  name: string,
  words: string,
  at: Rect,
  look: { readonly center?: boolean; readonly color?: Ink; readonly top?: boolean; readonly size?: number } = {},
): Child {
  const value = textFromMarkdown(words, "caption")
  const color: Ink = look.color ?? { var: "text" }
  const spans = value.spans.length === 0 ? [{ end: value.chars.length }] : value.spans
  return drawBlock({
    type: "shape",
    name,
    props: {
      ...place(at),
      geometry: { kind: "rect" },
      text: {
        ...value,
        padding: noPadding,
        resize: "fixed",
        alignV: look.top ? "top" : "center",
        spans: spans.map((span) => ({
          ...span,
          size: look.size === undefined ? "{size.24}" : `{size.${String(look.size)}}`,
          color,
        })),
        paras: value.paras.map((para) => ({ ...para, align: look.center ? "center" : "left" })),
      },
    },
  })
}

export function badge(
  name: string,
  number: number,
  at: Rect,
  { disc, ink }: BadgeColors = zoneBadge,
  size?: number,
): Child {
  const label = posterText(name, `**${String(number)}**`, at, {
    color: ink,
    center: true,
    ...(size === undefined ? {} : { size }),
  })
  return drawBlock({
    type: "shape",
    name,
    props: { ...label.props, radius: at.w / 2, fills: [{ kind: "solid", color: disc }] },
  })
}

export function posterIcon(name: string, label: string, rect: Rect): Child {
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

type Paint = {
  readonly kind: "solid"
  readonly color: { readonly var: "accent1" | "background" | "background2" | "text2" }
  readonly opacity?: `{${string}}`
}
export type CardLook = {
  readonly fills: readonly Paint[]
  readonly strokes?: readonly Paint[]
  readonly stroke?: { readonly weight: `{${string}}`; readonly align: "inside"; readonly dash: "solid" }
}
const plainCard: CardLook = { fills: [{ kind: "solid", color: { var: "background2" } }] }
export const tintedCard: CardLook = { fills: [{ kind: "solid", color: { var: "background" } }] }
export const shadedCard: CardLook = {
  fills: [{ kind: "solid", color: { var: lightNode.color }, opacity: lightNode.opacity }],
  strokes: [{ kind: "solid", color: { var: lightNode.color } }],
  stroke: { weight: lightNode.weight, align: "inside", dash: "solid" },
}
export const bareCard: CardLook = { fills: [] }
export const outlinedCard: CardLook = { ...shadedCard, fills: [] }

export function posterCard(
  key: string,
  at: Rect,
  {
    icon,
    words,
    look: chosen,
    pad,
    above = false,
  }: {
    readonly icon: string
    readonly words: string
    readonly look?: CardLook
    readonly pad?: number
    readonly above?: boolean
  },
  { inset, iconSide, iconAbove, text, flat: bare }: PosterSizes,
): Child {
  const look = chosen ?? (bare ? bareCard : plainCard)
  const side = pad ?? inset / 2
  if (above && icon !== "") {
    const top = side + iconAbove + side
    return drawBlock({
      type: "frame",
      name: key,
      props: { ...place(at), layout: { mode: "none" }, ...look },
      children: [
        posterIcon(`${key} icon`, icon, { x: (at.w - iconAbove) / 2, y: side, w: iconAbove, h: iconAbove }),
        posterText(
          `${key} label`,
          words,
          { x: side, y: top, w: at.w - 2 * side, h: at.h - top - side },
          { size: text, center: true, top: true },
        ),
      ],
    })
  }
  const iconSpace = icon === "" ? 0 : iconSide + inset / 2
  return drawBlock({
    type: "frame",
    name: key,
    props: { ...place(at), layout: { mode: "none" }, ...look },
    children: [
      ...(icon === ""
        ? []
        : [posterIcon(`${key} icon`, icon, { x: side, y: (at.h - iconSide) / 2, w: iconSide, h: iconSide })]),
      posterText(
        `${key} label`,
        words,
        { x: side + iconSpace, y: 0, w: at.w - 2 * side - iconSpace, h: at.h },
        { size: text },
      ),
    ],
  })
}

export function stepsPanel(
  steps: readonly Step[],
  {
    x,
    y: top,
    w: width,
    h: room,
    columns = 1,
    heading = width,
    firstLine = false,
    titled = true,
  }: Rect & {
    readonly columns?: number
    readonly heading?: number
    readonly firstLine?: boolean
    readonly titled?: boolean
  },
  kit: Kit,
  refuse: Refuse,
  sizes: PosterSizes,
): { readonly frame: LayoutFrame; readonly height: number } {
  const { gap, badgeSide, stepGutter, stepGap, badgeColors, text } = sizes
  const columnWidth = (width - (columns - 1) * gap) / columns
  const perColumn = Math.ceil(steps.length / columns)
  const ends: number[] = []
  const lift = (badgeSide - kit.labelSize("1", "caption").h) / 2
  const first = titled ? stepGutter : 0
  let y = first
  const rows = steps.flatMap((step, index): readonly Child[] => {
    const column = Math.floor(index / perColumn)
    if (index % perColumn === 0 && index > 0) {
      ends.push(y)
      y = first
    }
    const left = column * (columnWidth + gap)
    const words = step.words ?? `${step.says?.trim()}\u00a0(${step.over.trim()})`
    const w = columnWidth - stepGutter
    const h = Math.ceil(kit.labelSize(words, "caption", w).h)
    const at = y
    y += Math.max(badgeSide, h) + stepGap
    return [
      badge(`Step ${String(index + 1)}`, index + 1, { x: left, y: at, w: badgeSide, h: badgeSide }, badgeColors, text),
      firstLine || h > badgeSide
        ? posterText(
            `Step ${String(index + 1)} description`,
            words,
            { x: left + stepGutter, y: at + lift, w, h },
            { top: true, size: text },
          )
        : posterText(
            `Step ${String(index + 1)} description`,
            words,
            { x: left + stepGutter, y: at, w, h: badgeSide },
            { size: text },
          ),
    ]
  })
  const height = Math.max(y, ...ends)
  if (height > room)
    refuse("path", `the step descriptions need ${String(height)} px of height and the poster has ${String(room)}`)
  return {
    frame: {
      type: "frame",
      name: "Steps",
      props: { ...place({ x, y: top, w: width, h: height }), layout: { mode: "none" } },
      children: [
        ...(titled
          ? [posterText("Steps heading", "**Steps**", { x: 0, y: 0, w: heading, h: badgeSide }, { size: text })]
          : []),
        ...rows,
      ],
    },
    height,
  }
}

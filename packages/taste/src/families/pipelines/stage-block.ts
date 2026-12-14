import { type Child, choice } from "../../tree/index.js"
import { type LayoutFrame, noPadding } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { place, posterSizes } from "../zones/index.js"
import type { Rect as Box } from "../zones/index.js"
import type { StageLayoutInput } from "./stage-layout.js"
import { stageLayout } from "./stage-room.js"
import { stagePoster } from "./stage-poster.js"
import type { Refuse, ZonePart } from "../zones/index.js"
import type { ZoneLink } from "../zones/index.js"

const stageSizes = ["auto", "slide", "poster"] as const
export const stageSize = choice(stageSizes, "auto")

type Limits = { readonly stages: number; readonly across: number; readonly elements: number; readonly links: number }
type PosterLimits = Limits & { readonly zones: number }
type KeyEntry = { readonly part: string; readonly props?: Readonly<Record<string, unknown>>; readonly words: string }

export type StageInput = {
  readonly path?: readonly string[]
  readonly size: (typeof stageSizes)[number]
  readonly title: string
  readonly elements: readonly ZonePart[]
  readonly links: readonly ZoneLink[]
}

export type StageBlock = {
  readonly frame: string
  readonly refuse: Refuse
  readonly slide: Limits
  readonly poster: PosterLimits
  readonly splitBy: (stages: readonly string[]) => string
  readonly cardStyle: NonNullable<StageLayoutInput["cardStyle"]>
  readonly key: readonly KeyEntry[]
  readonly posterKey: readonly KeyEntry[]
  readonly minimum: { readonly w: `{${string}}`; readonly h: `{${string}}` }
  readonly compact?: `{${string}}`
  readonly compactBare?: boolean
  readonly kinds?: `{${string}}`
  readonly drops?: boolean
  readonly plainCards?: boolean
  readonly laneBands?: boolean
  readonly clearOfFrames?: boolean
  readonly routeApart?: boolean
  readonly verbs?: boolean
  readonly lit?: (elements: readonly ZonePart[], links: readonly ZoneLink[]) => (link: ZoneLink) => boolean
  readonly field?: (
    elements: readonly ZonePart[],
  ) => { readonly name: string; readonly stages: readonly string[] } | undefined
  readonly posterSizes?: (kit: Kit) => { readonly inset: number; readonly gutter: number }
  readonly sizes: (
    kit: Kit,
  ) => Pick<StageLayoutInput, "gutterLimit" | "inset" | "cardFloor" | "rowGap" | "labelLines" | "share">
}

function fits({ elements, links }: Pick<StageInput, "elements" | "links">, limits: Limits) {
  const stages = elements.map(({ layer }) => layer.trim())
  return (
    elements.length <= limits.elements &&
    links.length <= limits.links &&
    new Set(stages).size <= limits.stages &&
    stages.every((stage) => stages.filter((name) => name === stage).length <= limits.across)
  )
}

export function stageFormOf(slide: Limits) {
  return (input: Pick<StageInput, "size" | "elements" | "links">) => {
    if (input.size === "poster") return "poster"
    return input.size === "auto" && !fits(input, slide) ? "poster" : undefined
  }
}

function legend(kit: Kit, entries: readonly KeyEntry[], sizing: Parameters<Kit["part"]>[2]) {
  return kit.part("legend", { name: "Key", sampleSize: "diagram", entries }, sizing)
}

function posterKey(kit: Kit, entries: readonly KeyEntry[], at: Box): LayoutFrame {
  return {
    type: "frame",
    name: "Key row",
    props: { ...place(at), layout: { mode: "row", gap: 0, padding: noPadding, align: "center-right" } },
    children: [legend(kit, entries, { sizing: { w: "hug", h: "hug" } })],
  }
}

function posterOf(spec: StageBlock, { title, elements, links }: StageInput, kit: Kit) {
  const { refuse, poster } = spec
  const stages = [...new Set(elements.map(({ layer }) => layer.trim()))]
  const split = (field: string, note: string): never => refuse(field, `${note}. ${spec.splitBy(stages)}`)
  const { page, gap } = posterSizes(kit)
  if (kit.number("{layout.slide.w}") < page.w)
    refuse("size", "the poster needs a wide slide (16:9). Switch the deck to wide, or use size slide and split it")
  if (!fits({ elements, links }, poster))
    split(
      "size",
      `the poster fits up to ${String(poster.stages)} stages, ${String(poster.across)} parts in a stage and ${String(poster.elements)} parts`,
    )
  const zones = stages.length + new Set(elements.flatMap(({ lane }) => (lane?.trim() ? [lane.trim()] : []))).size
  if (zones > poster.zones) split("elements", `the poster fits up to ${String(poster.zones)} stages and lanes together`)
  const aligned = {
    box: { x: 0, y: 0, w: page.w, h: 0, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: "hug" },
  } satisfies Parameters<Kit["part"]>[2]
  const heading = kit.part("label", { name: "Finding", text: title, size: "heading", align: "center" }, aligned)
  const titleHeight = Math.ceil(kit.labelSize(title, "heading", page.w).h)
  const room = { x: 0, y: 0, w: page.w, h: page.h - titleHeight - gap }
  const { system, steps } = stagePoster(
    {
      parts: elements,
      links,
      room,
      limits: { most: poster.stages, across: poster.across },
      cardStyle: spec.cardStyle,
      drops: spec.drops === true,
      clearOfFrames: spec.clearOfFrames === true,
      routeApart: spec.routeApart === true,
      ...spec.posterSizes?.(kit),
      ...(spec.plainCards === true ? { look: { outline: false } as const } : {}),
      refuse,
      split,
      ...(spec.posterKey.length === 0 ? {} : { key: (at: Box) => posterKey(kit, spec.posterKey, at) }),
    },
    kit,
  )
  return {
    type: "frame",
    name: spec.frame,
    props: {
      box: { x: 0, y: 0, w: page.w, h: page.h, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed", minW: page.w, minH: page.h },
      layout: { mode: "column", gap, padding: noPadding, align: "top-center" },
    },
    children: [
      heading,
      {
        type: "frame",
        name: "Poster",
        props: {
          box: { x: 0, y: 0, w: page.w, h: room.h, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          layout: { mode: "none" },
        },
        children: [system, steps],
      },
    ],
  } as const
}

export function lanesInOrder(elements: readonly ZonePart[], into: (lane: string) => string): readonly ZonePart[] {
  const first = elements[0]?.lane?.trim() ?? ""
  const names = new Set(elements.map(({ name }) => name.trim()))
  return elements.map((part) => {
    const lane = part.lane?.trim() ?? ""
    const later = lane !== "" && lane !== first
    return { ...part, lane: "", ...(later ? { layer: names.has(lane) ? into(lane) : lane } : {}) }
  })
}

export function pathLights(
  path: readonly string[] | undefined,
  elements: readonly ZonePart[],
  rule: (link: ZoneLink) => boolean,
): (link: ZoneLink) => boolean {
  if (path === undefined) return rule
  if (path.length === 0) return () => false
  const names = path.map((name) => name.trim())
  if (!names.some((name) => elements.some((part) => part.name.trim() === name))) return rule
  return ({ from, to }) => {
    const [start, end] = [names.indexOf(from.trim()), names.indexOf(to.trim())]
    return start >= 0 && end > start
  }
}

export function buildStageBlock(spec: StageBlock, input: StageInput, kit: Kit, width?: number): LayoutFrame {
  const { title, elements, links } = input
  if (stageFormOf(spec.slide)(input) === "poster") return posterOf(spec, input, kit)
  if (!fits(input, spec.slide)) spec.refuse("size", "use auto or poster for a larger system")
  const body = kit.number("{layout.region.body.w}")
  const w = Math.min(body, Math.max(kit.number(spec.minimum.w), width ?? body))
  const compact = spec.compact !== undefined && kit.number(spec.compact) > 0
  const bare = compact && spec.compactBare === true
  const kinds = spec.kinds === undefined || kit.number(spec.kinds) > 0
  const parts = elements.map((part) => ({
    ...part,
    ...(bare ? { icon: "" } : {}),
    ...(kinds ? {} : { type: "" }),
    ...(compact ? { technology: "", does: "" } : {}),
    ...(bare ? { type: "" } : {}),
  }))
  const { child } = stageLayout(
    {
      title,
      parts,
      links,
      width: w,
      limits: { most: spec.slide.stages, across: spec.slide.across },
      cardStyle: spec.cardStyle,
      drops: spec.drops === true,
      laneBands: spec.laneBands === true,
      verbs: spec.verbs === true,
      ...(spec.field?.(elements) === undefined ? {} : { field: spec.field(elements)! }),
      lights: pathLights(input.path, elements, spec.lit?.(elements, links) ?? (() => false)),
      refuse: spec.refuse,
      ...spec.sizes(kit),
    },
    kit,
  )
  return stageSlide(kit, { name: spec.frame, title, child, w, key: spec.key.length === 0 ? undefined : spec.key })
}

export function stageSlide(
  kit: Kit,
  {
    name,
    title,
    child,
    w,
    key,
    below = [],
  }: {
    readonly name: string
    readonly title: string
    readonly child: LayoutFrame & { readonly props: { readonly box: { readonly w: number } } }
    readonly w: number
    readonly key?: readonly KeyEntry[] | undefined
    readonly below?: readonly Child[]
  },
): LayoutFrame {
  const aligned = {
    box: { x: 0, y: 0, w: child.props.box.w, h: 0, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: "hug" },
  } satisfies Parameters<Kit["part"]>[2]
  return {
    type: "frame",
    name,
    props: {
      box: { x: 0, y: 0, w, h: kit.number("{layout.region.body.h}"), rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
      layout: { mode: "column", gap: "{space.200}", padding: noPadding, align: "center-left" },
    },
    children: [
      kit.part("label", { name: "Finding", text: title, size: "heading", align: "left" }, aligned),
      child,
      ...(key === undefined ? [] : [legend(kit, key, aligned)]),
      ...below,
    ],
  }
}

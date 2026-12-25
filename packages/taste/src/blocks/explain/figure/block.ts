import { resolveColor } from "@airdesign/doom"
import {
  BlockPropertyError,
  type LayoutFrame,
  type Property,
  columnFrame,
  counts,
  drawBlock,
  list,
  originBox,
  plotFrame,
  type TemplateNode,
  text,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import {
  type Scene,
  type Studio,
  readStudio,
  drawStudio,
  keepStudio,
  keptStudio,
  paintStudio,
  placeStudio,
  figureCaps,
  liveFigure,
  paintFigure,
  readScene,
  seenAs,
  stepLabels,
  unprintedStudio,
} from "../../../families/figures/index.js"
import { viseCamera, viseGroups, viseParts } from "./sample.js"
import { dimensionLayers } from "./dimension-layers.js"

type Fields = Readonly<Record<string, string | number | readonly number[]>>
type Angles = { readonly azimuth: number; readonly elevation: number }

const isObject = (value: unknown) => typeof value === "object" && value !== null && !Array.isArray(value)
const field = <const T extends Fields | Angles | { readonly apart: number }>(
  type: string,
  fallback: T,
): Property<T> => ({
  type,
  default: fallback,
  accepts: (value): value is T => isObject(value),
})
const item = (type: string) => field<Fields>(type, {})
const listed = <T extends Fields>(list: Property<readonly T[]>): Property<readonly T[]> => ({
  ...list,
  accepts: (value): value is readonly T[] => Array.isArray(value) && value.every(isObject),
})

type Lit = Scene | Pick<Studio, "pins" | "lit" | "measures">

function litOf(scene: Lit) {
  if ("lit" in scene) return scene.lit
  const seen = seenAs(scene)
  const lit = new Set(
    [...scene.parts, ...scene.arrows].filter((part) => seen(part).tone === "lit").map((part) => part.name),
  )
  return (on: string) => lit.has(on)
}

const twoSided = (kit: Kit) =>
  kit.number("{sizing.figure.minimum.w}") + 2 * (kit.number("{sizing.figure.label.w}") + kit.number("{space.300}"))

const labelsOf = (kit: Kit, scene: Lit, wide: number) => {
  const w = kit.number("{sizing.figure.label.w}")
  const lit = litOf(scene)
  const { steps, texts } = stepLabels(scene.pins.map(({ label }) => label))
  return {
    w,
    gap: kit.number("{space.300}"),
    space: kit.number("{gap.group}"),
    line: kit.labelSize("M", "body2", w).h,
    inset: kit.number("{space.100}"),
    heights: scene.pins.map(({ on }, at) => kit.labelSize(lit(on) ? `**${texts[at]!}**` : texts[at]!, "body2", w).h),
    steps,
    ...(wide < twoSided(kit) && { single: true as const }),
  }
}

const headerOf = (title: string, subtitle: string, kit: Kit, w: number) =>
  (title === "" ? 0 : Math.ceil(kit.labelSize(`**${title}**`, "body", w).h)) +
  (subtitle === "" ? 0 : Math.ceil(kit.labelSize(subtitle, "body2", w).h)) +
  (title === "" && subtitle === "" ? 0 : kit.number("{space.300}"))

const leastOf = (
  { title, subtitle, pins }: { readonly title: string; readonly subtitle: string; readonly pins: readonly Fields[] },
  kit: Kit,
  columns: 1 | 2,
) => {
  const least = kit.number("{sizing.figure.minimum.w}")
  if (pins.length === 0) return { w: least }
  const [column, gap, space] = [
    kit.number("{sizing.figure.label.w}"),
    kit.number("{space.300}"),
    kit.number("{gap.group}"),
  ]
  const w = least + columns * (column + gap)
  const tallest = pins
    .map(({ label }) => kit.labelSize(`**${String(label)}**`, "body2", column).h)
    .toSorted((a, b) => b - a)
    .slice(0, Math.ceil(pins.length / columns))
  const labels = tallest.reduce((sum, h) => sum + h, 0) + space * (tallest.length - 1)
  return { w, h: Math.ceil(labels + headerOf(title.trim(), subtitle.trim(), kit, w)) }
}

type Live = Extract<ReturnType<typeof drawStudio>, { kind: "live" }>

const isLive = (drawn: unknown): drawn is Live =>
  typeof drawn === "object" && drawn !== null && "kind" in drawn && drawn.kind === "live"

const marksOf = (kit: Kit, scene: Lit) =>
  "measures" in scene && scene.measures.length
    ? {
        dimensions: {
          sizes: scene.measures.map(({ text }) => {
            const { w, h } = kit.labelSize(text, "body2")
            return [Math.ceil(w), Math.ceil(h)] as const
          }),
          reach: {
            offset: kit.number("{space.500}"),
            gap: kit.number("{space.100}"),
            over: kit.number("{space.200}"),
            edge: kit.number("{part.leader-line.weight}"),
          },
        },
      }
    : {}

const looks = (kit: Kit, scene: Lit, wide: number) => ({
  ...marksOf(kit, scene),
  labels: labelsOf(kit, scene, wide),
  pad: kit.number("{sizing.figure.pad}"),
  shade: [
    "{opacity.figure.shade.0}",
    "{opacity.figure.shade.1}",
    "{opacity.figure.shade.2}",
    "{opacity.figure.shade.3}",
  ] as const,
  shares: [
    "{opacity.figure.shade.0}",
    "{opacity.figure.shade.1}",
    "{opacity.figure.shade.2}",
    "{opacity.figure.shade.3}",
  ].map((name) => kit.number(name as `{${string}}`)),
  ...(kit.lightOnDark
    ? {
        lift: {
          top: kit.number("{sizing.figure.lift.top}"),
          shade: [
            "{sizing.figure.lift.0}",
            "{sizing.figure.lift.1}",
            "{sizing.figure.lift.2}",
            "{sizing.figure.lift.3}",
          ].map((name) => kit.number(name as `{${string}}`)),
        },
      }
    : {}),
  finish: {
    base: kit.number("{sizing.figure.finish.base}"),
    structure: kit.number("{sizing.figure.finish.structure}"),
    subject: kit.number("{sizing.figure.finish.subject}"),
  },
  shadowReach: kit.number("{sizing.figure.shadow.reach}"),
  litBody: kit.number("{sizing.figure.lit.body}"),
  litShade: ["{sizing.figure.lit.0}", "{sizing.figure.lit.1}", "{sizing.figure.lit.2}", "{sizing.figure.lit.3}"].map(
    (name) => kit.number(name as `{${string}}`),
  ),
  marks: { tail: kit.number("{sizing.figure.needle.tail}"), dot: kit.number("{sizing.figure.dot}") },
})

const guidance = [
  "For realistic products, read the studio skill. Use studio {materials:[{name,finish,color,metalness,roughness,coat,emission,transmission,grain,pattern}],light,environment,exposure,ground} and parts {name,material,shape,at,rotate,scale,group,repeat}. Omit studio for technical drawings.",
  "Draw a real machine whose working is the point of the slide: 30 or more small, precise parts in world units, z up, standing on the ground with no base plate or ruler.",
  "Solids are box { at: lowest corner, size: [w, d, h], round, bevel }, cylinder { at: centre of its base, radius, height } and rod { at: centre of its start, axis x or y, length, radius }. Details sit on a box, cylinder or rod named by on: ticks { at, axis x or y, length, every, major, mark } or { at: centre, axis round, radius, count, major, mark }, knurl { count }, ring { at, radius }, dots { at, columns, rows, gap } and needle { at, length, turn }. An arrow { on: a part's name, and one of move or turn: +x, -x or x for both ways along or round an axis, move: forward or back along a pipe, or through: +x through a body } shows how that part moves and moves with it.",
  `Round parts are turned { at, axis x, y or z, profile: [[position, radius], ...] } for a pulley, flange, bell, knob or gear blank, its profile 2 to ${String(figureCaps.profile)} pairs from end to end, two pairs at one position making a step, and ball { at: centre, radius }. A pipe or cable is pipe { points: [[x, y, z], ...], radius, bend, collars: [{ at: 0 to 1 along it, radius, length }] }: 2 to ${String(figureCaps.route)} points, bend the radius its centre line turns on, at least 1.5 times the pipe radius and 2.5 times when left out, collars on straight legs. End a pipe on a flat face.`,
  "Give every part a name and a tone: base, structure, subject, ghost for a cover drawn as its outline so the parts behind show, or lit for the one part the slide is about; an arrow lit is blue. A name is 1 to 40 letters, digits, spaces and . , ' ( ) / # & + : -. Put parts that move together in a group, list each group once in groups with an apart offset that pose apart (0 to 1) takes it to, and leave group out for a part that stays put.",
  `To teach, turn it with camera, take it apart with pose apart, light one part or group by its name with highlight while the rest go quiet, and name up to ${String(figureCaps.pins)} parts with pins { on: a part's name, label }, set beside it with a line to each. Put the claim in the slide's title. Show one pose per slide. Smart Move crossfades studio poses.`,
  `Parts meet flush, tangent or rim on surface, never sunk in: a figure refuses two solids that share volume. Write a shaft through a housing as the pieces that show, each ending on the housing's face, as the vise's lead screw ends on the jaw boss. A figure holds ${String(figureCaps.parts)} parts and a scene of ${figureCaps.bytes.toLocaleString("en-US")} bytes.`,
].join("\n\n")

export const figure = defineBlock({
  name: "figure",
  evidence: ["A model and facts for each of its parts"],
  layout: "plot",
  purpose: "Show how a product or machine works with a realistic 3D model, cutaway or exploded view.",
  guidance,
  minimum: (props, _form, kit) => ({ w: leastOf(props, kit, 1).w }),
  props: {
    title: text("", titleMeaning),
    subtitle: text("", subtitleMeaning),
    studio: field<Fields>(
      "{ materials, light?, environment?, exposure?, ground? } for realistic 3D, or {} for technical drawings",
      {},
    ),
    camera: field<Angles>(
      "{ azimuth: -360 to 360, elevation: 0 to 90 } in degrees; a studio camera also takes lens, target, zoom, aperture, focus and eye",
      counts(viseCamera),
    ),
    pose: field<{ readonly apart: number }>("{ apart: 0 to 1, parts }", { apart: 0 }),
    groups: listed(list(item("{ name, apart: [x, y, z] }"), viseGroups, figureCaps.groups)),
    parts: listed(
      list(
        item(
          "a studio part with material and shape, or a box, cylinder, rod, turned, ball, pipe, ticks, knurl, ring, dots, needle or arrow",
        ),
        viseParts,
        figureCaps.parts,
      ),
    ),
    highlight: text("", "the name of the part or group to light while the rest go quiet, or empty"),
    pins: listed(list(item("{ on: a part's name, label }"), [], figureCaps.pins)),
  },
  variants: [],
  advice: "Split a larger machine into two figures, one per assembly.",
  fitWidth: true,
  fitHeight: true,
  prints: ({ studio }) => Object.keys(studio ?? {}).length > 0,
  build: ({ title, subtitle, ...scene }, kit, _form, width, height, unprinted): LayoutFrame => {
    const { studio, ...technical } = scene
    const shown = unprinted === true ? unprintedStudio : (raw: typeof scene) => keptStudio(raw) ?? readStudio(raw)
    const read = Object.keys(studio).length ? shown(scene) : readScene(technical)
    const gap = kit.number("{space.300}")
    const w = width ?? kit.number("{layout.region.body.w}")
    const { h: minH } = leastOf({ title, subtitle, pins: scene.pins }, kit, w < twoSided(kit) ? 1 : 2)
    const header = chartHeader({ title: title.trim(), subtitle: subtitle.trim() }, kit)
    const used = headerOf(title.trim(), subtitle.trim(), kit, w)
    const room = { w, h: Math.max(gap, (height ?? kit.number("{layout.region.body.h}")) - used) }
    const frame = { ...room, ...looks(kit, read, w) }
    const painted = "lit" in read ? paintStudio(read, frame) : paintFigure(read, frame)
    if (!painted.fits)
      throw new BlockPropertyError(
        "parts",
        `figure: this figure draws ${String(painted.count)} layers and a figure holds ${figureCaps.layers.toLocaleString("en-US")} layers: use fewer parts, details or round parts`,
      )
    const plot = {
      box: originBox(painted.w, painted.h),
      sizing: { w: "fixed", h: "fixed" },
      x: { kind: "linear", min: 0, max: painted.w },
      y: { kind: "linear", min: 0, max: painted.h },
    } as const
    const lit = litOf(read)
    const named = painted.callouts.flatMap(({ on, side, point, end, label }): readonly TemplateNode[] => {
      const pin = read.pins.find((each) => each.on === on)!
      const [from, to, words] = [`Point: ${on}`, `End: ${on}`, `Label: ${on}`]
      const spot = (name: string, [x, y]: readonly [number, number]): TemplateNode => ({
        type: "frame",
        name,
        props: { box: { ...originBox(0, 0), x, y }, absolute: true, sizing: { w: "fixed", h: "fixed" } },
        children: [],
      })
      return [
        spot(from, point),
        spot(to, end),
        kit.part(
          "label",
          {
            name: words,
            text: stepLabels([pin.label]).texts[0]!,
            size: "body2",
            align: side === "left" ? "right" : "left",
            emphasis: lit(on) ? "emphasised" : "default",
          },
          {
            box: { ...originBox(label.w, label.h), x: label.x, y: label.y },
            absolute: true,
            sizing: { w: "fixed", h: "hug" },
          },
        ),
        kit.part("leader-line", {
          name: `Leader: ${on}`,
          from,
          to,
          fromSite: "c",
          toSite: "c",
          start: "dot",
          backing: "drawing",
          emphasis: lit(on) ? "emphasised" : "default",
        }),
      ]
    })
    const measured = ("marks" in painted ? painted.marks : []).flatMap((mark, at) =>
      dimensionLayers(kit, mark, `${String(at + 1)} ${mark.text}`, painted.h),
    )
    const drawing = drawBlock(plotFrame("Figure", plot, [...painted.layers, ...named, ...measured]))
    return columnFrame(
      "Figure block",
      {
        box: originBox(w, 0),
        sizing: { w: "fixed", h: "hug", ...(minH === undefined ? {} : { minH }) },
        gap,
        align: "top-center",
      },
      title.trim() === "" && subtitle.trim() === "" ? [drawing] : [header, drawing],
    )
  },
  draw: ({ title: _title, subtitle: _subtitle, ...scene }, quality) =>
    Object.keys(scene.studio).length ? drawStudio(readStudio(scene), quality) : undefined,
  keep: keepStudio,
  sketch: ({ title: _title, subtitle: _subtitle, ...scene }, kit, theme, { w, h, rough, drawn }) => {
    if (isLive(drawn))
      return placeStudio(drawn, {
        w,
        h,
        ...looks(kit, { pins: drawn.labels, lit: (on) => drawn.lit.includes(on), measures: drawn.measures }, w),
      })
    const { studio, ...technical } = scene
    const read = Object.keys(studio).length ? readStudio(scene) : readScene(technical)
    if ("lit" in read)
      return placeStudio(drawStudio(read, rough === true ? "drag" : "view"), { w, h, ...looks(kit, read, w) })
    return liveFigure(
      read,
      { w, h, ...looks(kit, read, w) },
      (alias) => kit.number(alias),
      (color) => resolveColor(color, theme),
      rough === true,
    )
  },
})

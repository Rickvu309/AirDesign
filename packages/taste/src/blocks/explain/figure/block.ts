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
  rowFrame,
  text,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { figureCaps, liveFigure, paintFigure, readScene } from "../../../families/figures/index.js"
import { viseCamera, viseGroups, viseParts, viseSubtitle, viseTitle } from "./sample.js"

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

const looks = (kit: Kit) => ({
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
  ...(kit.number("{sizing.rows.lightMarks}") > 0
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
  litBody: kit.number("{sizing.figure.lit.body}"),
  litShade: ["{sizing.figure.lit.0}", "{sizing.figure.lit.1}", "{sizing.figure.lit.2}", "{sizing.figure.lit.3}"].map(
    (name) => kit.number(name as `{${string}}`),
  ),
  marks: { tail: kit.number("{sizing.figure.needle.tail}"), dot: kit.number("{sizing.figure.dot}") },
  pin: kit.number("{part.marker-number.size}") + kit.number("{space.100}"),
})

const guidance = [
  "Draw a real machine whose working is the point of the slide: 40 or more small, precise parts in world units, z up.",
  "Solids are box { at: lowest corner, size: [w, d, h], round, bevel }, cylinder { at: centre of its base, radius, height } and rod { at: centre of its start, axis x or y, length, radius }. Details sit on a box, cylinder or rod named by on: ticks { at, axis x or y, length, every, major, mark } or { at: centre, axis round, radius, count, major, mark }, knurl { count }, ring { at, radius }, dots { at, columns, rows, gap } and needle { at, length, turn }.",
  `Round parts are turned { at, axis x, y or z, profile: [[position, radius], ...] } for a pulley, flange, bell, knob or gear blank, its profile 2 to ${String(figureCaps.profile)} pairs from end to end, two pairs at one position making a step, and ball { at: centre, radius }. A pipe or cable is pipe { points: [[x, y, z], ...], radius, bend, collars: [{ at: 0 to 1 along it, radius, length }] }: 2 to ${String(figureCaps.route)} points, bend the radius its centre line turns on, at least 1.5 times the pipe radius and 2.5 times when left out, collars on straight legs. End a pipe on a flat face.`,
  "Give every part a name and a tone: base, structure, subject, or lit for the one part the slide is about. A name is 1 to 40 letters, digits, spaces and . , ' ( ) / # & + : -. Put parts that move together in a group, list each group once in groups with an apart offset that pose apart (0 to 1) takes it to, and leave group out for a part that stays put.",
  "To teach, turn it with camera, take it apart with pose apart, light one part or group by its name with highlight while the rest go quiet, and number parts with pins { on: a part's name, label }, listed in a key beside the figure. Show steps as one slide each with the same figure in a new pose: present mode moves the parts between them.",
  `Parts meet flush, tangent or rim on surface, never sunk in: a figure refuses two solids that share volume. Write a shaft through a housing as the pieces that show, each ending on the housing's face, as the vise's lead screw ends on the jaw boss. A figure holds ${String(figureCaps.parts)} parts and a scene of ${figureCaps.bytes.toLocaleString("en-US")} bytes.`,
].join("\n\n")

export const figure = defineBlock({
  name: "figure",
  evidence: ["A model and facts for each of its parts"],
  layout: "plot",
  purpose: "Show a real machine in 3D as named parts, so a reader learns how it works.",
  guidance,
  minimum: { w: "{sizing.figure.minimum.w}" },
  props: {
    title: text(viseTitle, titleMeaning),
    subtitle: text(viseSubtitle, subtitleMeaning),
    camera: field<Angles>("{ azimuth: -360 to 360, elevation: 10 to 80 } in degrees", counts(viseCamera)),
    pose: field<{ readonly apart: number }>("{ apart: 0 to 1 }", { apart: 0 }),
    groups: listed(list(item("{ name, apart: [x, y, z] }"), viseGroups, figureCaps.groups)),
    parts: listed(
      list(
        item("a box, cylinder, rod, turned, ball, pipe, ticks, knurl, ring, dots or needle"),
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
  build: ({ title, subtitle, ...scene }, kit, _form, width, height): LayoutFrame => {
    const read = readScene(scene)
    const gap = kit.number("{space.300}")
    const w = width ?? kit.number("{layout.region.body.w}")
    const header = chartHeader({ title: title.trim(), subtitle: subtitle.trim() }, kit)
    const used =
      (title.trim() === "" ? 0 : kit.labelSize(`**${title.trim()}**`, "body", w).h) +
      (subtitle.trim() === "" ? 0 : kit.labelSize(subtitle.trim(), "body2", w).h) +
      (title.trim() === "" && subtitle.trim() === "" ? 0 : 2 * gap)
    const key = read.pins.length === 0 ? 0 : kit.number("{sizing.figure.key.w}") + gap
    const room = {
      w: w - key,
      h:
        height === undefined
          ? Math.max(kit.number("{sizing.figure.minimum.h}"), kit.number("{layout.region.body.h}") - used)
          : Math.max(gap, height - used),
      fill: true,
    }
    const painted = paintFigure(read, { ...room, ...looks(kit) })
    if (!painted.fits)
      throw new BlockPropertyError(
        "parts",
        `figure: this figure draws ${String(painted.layers.length)} layers and a figure holds ${figureCaps.layers.toLocaleString("en-US")} layers: use fewer parts, details or round parts`,
      )
    const plot = {
      box: originBox(painted.w, painted.h),
      sizing: { w: "fixed", h: "fixed" },
      x: { kind: "linear", min: 0, max: painted.w },
      y: { kind: "linear", min: 0, max: painted.h },
    } as const
    const figure = plotFrame("Figure", plot, painted.layers)
    const drawing = drawBlock(
      painted.pins.length === 0
        ? figure
        : {
            type: "frame",
            name: "Figure view",
            props: { box: plot.box, sizing: plot.sizing },
            children: [
              figure,
              plotFrame(
                "Pins",
                plot,
                painted.pins.map(([x, y], at) =>
                  kit.part(
                    "marker-number",
                    { name: `Pin ${String(at + 1)}`, number: at + 1 },
                    { plot: { x, y: painted.h - y } },
                  ),
                ),
              ),
            ],
          },
    )
    const shown =
      key === 0
        ? drawing
        : rowFrame("Figure and key", { sizing: { w: "fill", h: "hug" }, gap, align: "center-left" }, [
            drawing,
            columnFrame(
              "Key",
              {
                box: originBox(key - gap, 0),
                sizing: { w: "fixed", h: "hug" },
                gap: "{gap.related}",
                align: "top-left",
              },
              read.pins.map(({ label }, at) =>
                rowFrame(
                  `Key ${String(at + 1)}`,
                  { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}", align: "center-left" },
                  [
                    kit.part("marker-number", { name: `Key ${String(at + 1)} number`, number: at + 1 }),
                    kit.part("note", { name: `Key ${String(at + 1)} label`, text: label }),
                  ],
                ),
              ),
            ),
          ])
    return columnFrame(
      "Figure block",
      { box: originBox(w, 0), sizing: { w: "fixed", h: "hug" }, gap, align: "top-center" },
      title.trim() === "" && subtitle.trim() === "" ? [shown] : [header, shown],
    )
  },
  sketch: ({ title: _title, subtitle: _subtitle, ...scene }, kit, theme, { w, h, rough }) =>
    liveFigure(
      readScene(scene),
      { w, h, fill: true, ...looks(kit) },
      (alias) => kit.number(alias),
      (color) => resolveColor(color, theme),
      rough === true,
    ),
})

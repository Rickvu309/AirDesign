import { advise, choice, pick, rows, text, keysOf, counts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, plotFrame, rowFrame } from "../../../tree/index.js"
import { shades } from "../../../parts/index.js"
import { chartFrame, lit, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { donutCentre } from "./donut-centre.js"
import { type Part, partOrder, wholeOf } from "../../../families/plots/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ most: 5 })
const half = 1 / 2
const turn = Math.PI * 2
const unit = { kind: "linear", min: -1, max: 1 } as const
const point = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const
const disc = { x: 0, y: 0, w: "{sizing.pie}", h: "{sizing.pie}", rotation: 0, flipH: false, flipV: false } as const

type Placed = Part & { readonly at: number; readonly middle: number }

function settled(
  wanted: readonly number[],
  { edge, spacing }: { readonly edge: number; readonly spacing: number },
): readonly number[] {
  const top = 1 - edge
  const low = edge - 1
  const placed: number[] = []
  for (const y of wanted) placed.push(Math.min(y, placed.at(-1) === undefined ? top : placed.at(-1)! - spacing))
  for (let at = placed.length - 1; at >= 0; at -= 1)
    placed[at] = Math.max(placed[at]!, at === placed.length - 1 ? low : placed[at + 1]! + spacing)
  return placed
}

function heightsOf(side: readonly Placed[], labelRoom: Parameters<typeof settled>[1]): ReadonlyMap<number, number> {
  const fromTop = side.toSorted((a, b) => Math.cos(b.middle * turn) - Math.cos(a.middle * turn))
  const ys = settled(
    fromTop.map(({ middle }) => Math.cos(middle * turn)),
    labelRoom,
  )
  return new Map(fromTop.map(({ at }, i) => [at, ys[i]!]))
}

function similar(parts: readonly Part[], dominant: number, spread: number): boolean {
  const sizes = parts.map(({ share }) => share).toSorted((a, b) => b - a)
  return sizes[0]! < sizes[1]! * dominant && sizes[0]! < sizes.at(-1)! * spread
}

export const pie = defineBlock({
  name: "pie",
  evidence: ["One total divided into categories or units"],
  purpose: "Show the parts of one total.",
  guidance:
    'Give two to five parts as shares in percent that add up to 100, with one part clearly larger than the rest. Combine the smallest parts as Other and name an unknown share "Not stated". Parts of similar size, rates and answers that can fall in more than one part go to a bar block. The donut centre names the whole.',
  layout: "plot",
  minimum: { w: "{sizing.pie.minimum.w}", h: "{sizing.pie.minimum.h}" },
  props: {
    title: text("Cloud is now over half of revenue", titleMeaning),
    subtitle: text("Share of group revenue by product line, 2026, %", subtitleMeaning),
    parts: rows([
      ["Cloud", 54],
      ["Licences", 21],
      ["Services", 15],
      ["Support", 10],
    ]),
    focus: pick(
      'the part the title is about, drawn in the accent; leave it out to light the largest part, or give "" for none',
    ),
    order: partOrder,
    variant: choice(["donut", "pie"], "donut"),
    whole: text("", 'text in the donut\'s centre naming the whole, such as "**$240M**\\nrevenue", or ""'),
    source: sourceProperty,
  },
  variants: ["donut", "pie"],
  build: ({ source, title, subtitle, parts: given, focus: chosen, order, variant, whole: centre }, kit) => {
    const { focus } = lit("pie", given, chosen, "largest")
    const { parts, note } = wholeOf("pie", given, { order })
    if (parts.length > rules.most)
      advise(
        "parts",
        "block-count",
        `${String(parts.length)} parts are more than the ${String(rules.most)} a pie reads well with. Combine the smallest parts as Other, placed last, or compare them in a bar block.`,
      )
    if (similar(parts, kit.number("{layout.region.pie.dominantRatio}"), kit.number("{layout.region.pie.spreadRatio}")))
      advise("parts", "block-form", "the parts are of similar size, which a pie hides. Compare them in a bar block.")
    const hole = variant === "donut" ? kit.number("{layout.region.pie.holeShare}") : 0
    const keys = keysOf(parts.map(({ name }) => name))
    const placed = parts.map((part, at) => ({ ...part, at, middle: (part.from + part.to) * half }))
    const right = placed.filter(({ middle }) => middle <= half)
    const left = placed.filter(({ middle }) => middle > half)
    const labelRoom = {
      edge: kit.number("{layout.region.pie.labelEdgeShare}"),
      spacing: kit.number("{layout.region.pie.labelSpacingShare}"),
    }
    const heights = new Map([...heightsOf(right, labelRoom), ...heightsOf(left, labelRoom)])
    const unlit = placed.filter(({ name }) => name !== focus)
    const named = (side: readonly Placed[], beside: "left" | "right"): LayoutFrame =>
      plotFrame(
        beside === "right" ? "Right names" : "Left names",
        {
          box: { ...point, h: "{sizing.pie}" },
          sizing: { w: "fill", h: "fixed" },
          x: { kind: "linear", min: 0, max: 1 },
          y: unit,
        },
        side.map(({ name, printed, at }) =>
          kit.part(
            "value-label",
            {
              name: `Name: ${keys[at]!}`,
              text: name === focus ? `**${printed} ${name}**` : `**${printed}** ${name}`,
              fit: "wrap",
              side: beside,
            },
            { plot: { x: [0, 1], y: heights.get(at)! } },
          ),
        ),
      )
    const disk: LayoutFrame = plotFrame("Pie", { box: disc, sizing: { w: "fixed", h: "fixed" }, x: unit, y: unit }, [
      ...placed.map(({ name, from, to, at }) =>
        kit.part("slice", {
          name: `Slice: ${keys[at]!}`,
          from,
          to,
          hole,
          emphasis: name === focus ? "emphasised" : "default",
          shade:
            shades[
              Math.max(
                0,
                unlit.findIndex((each) => each.at === at),
              ) % shades.length
            ]!,
        }),
      ),
      ...placed.map(({ middle, at }): Child => ({
        type: "frame",
        name: `Anchor: ${keys[at]!}`,
        props: {
          box: point,
          sizing: { w: "fixed", h: "fixed" },
          plot: { x: Math.sin(middle * turn), y: Math.cos(middle * turn) },
        },
        children: [],
      })),
      ...(hole === 0 || centre === ""
        ? []
        : [donutCentre(kit, centre, kit.number("{layout.region.pie.centreLabelShare}"))]),
    ])
    return chartFrame(
      "Pie chart",
      "{layout.region.pie.w}",
      { title, subtitle, source, sourceBeforeNote: true },
      rowFrame(
        "Plot",
        { sizing: { w: "fill", h: source.trim() === "" ? "fill" : "hug" }, gap: "{gap.group}", align: "top-center" },
        [
          named(left, "left"),
          disk,
          named(right, "right"),
          ...placed.map(({ middle, at }) =>
            kit.part("leader-line", {
              name: `Leader: ${keys[at]!}`,
              from: `Anchor: ${keys[at]!}`,
              to: `Name: ${keys[at]!}`,
              fromSite: "c",
              toSite: middle <= half ? "l" : "r",
            }),
          ),
        ],
      ),
      kit,
      note,
    )
  },
})

import { choice, focusIn, rows, text, keysOf, counts } from "../../../block-props.js"
import { fixedFacts } from "../../../fixed-facts.js"
import { type LayoutFrame, columnFrame, gridFrame, originBox, plotFrame } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { shades } from "../../../parts/segment.js"
import { isStrong, rampFill, type RampStep, rampSteps } from "../../../ramps.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { sourceProperty } from "../../../families/charts/source-line.js"
import { type Part, partOrder, wholeOf } from "../../../families/plots/whole.js"

const rules = counts({ parts: 4, ordered: 5 })
const half = 1 / 2
const strongest = rampSteps.at(-1)!

type Look = {
  readonly insideShare: number
  readonly focus: string
  readonly unlit: readonly Part[]
  readonly keys: readonly string[]
  readonly steps: readonly RampStep[] | undefined
}

const rampStepsFor = (count: number) => {
  const first = Math.min(2, strongest - count + 1)
  return Array.from(
    { length: count },
    (_, k) => rampSteps[first + Math.round((k * (strongest - first)) / (count - 1)) - 1]!,
  )
}

function fillOf(part: Part, { focus, unlit, steps }: Look, k: number) {
  const step = steps?.[k]
  if (step !== undefined) {
    const ramp = rampFill("sequential", step)
    return { fill: { ramp }, strong: isStrong(ramp) }
  }
  const lit = part.name === focus
  return {
    fill: {
      emphasis: lit ? ("emphasised" as const) : ("default" as const),
      shade: shades[unlit.findIndex((each) => each.name === part.name)] ?? "darkest",
    },
    strong: lit,
  }
}

const wordsOf = ({ name, printed, share }: Part, { focus, insideShare }: Look) => {
  const words = share < insideShare ? `**${printed}** ${name}` : name
  return name === focus ? `**${words}**` : words
}

function namesUnder(parts: readonly Part[], look: Look, kit: Kit): LayoutFrame {
  return gridFrame(
    "Names",
    {
      sizing: { w: "fill", h: "hug" },
      columns: parts.map(({ share }) => ({ fr: share * fixedFacts.percentPerWhole })),
      rows: ["hug"],
    },
    parts.map((part, k) =>
      kit.part("label", {
        name: `Name: ${look.keys[k]!}`,
        text: wordsOf(part, look),
        size: "caption",
        align: "center",
      }),
    ),
  )
}

function keyUnder(parts: readonly Part[], look: Look, kit: Kit) {
  return kit.part(
    "legend",
    {
      spacing: "series",
      entries: parts.map((part, k) => ({
        part: "segment",
        words: wordsOf(part, look),
        key: look.keys[k]!,
        label: `Name: ${look.keys[k]!}`,
        props: fillOf(part, look, k).fill,
      })),
    },
    { sizing: { w: "fill", h: "hug" } },
  )
}

export const compositionBar = defineBlock({
  name: "composition-bar",
  evidence: ["One total divided into categories or units"],
  purpose: "Split one total into its parts.",
  guidance:
    'Give two to four parts as shares in percent that add up to 100, five when they form an ordered scale such as age bands. Keep a natural order such as time or size bands with order "given"; otherwise the largest part comes first and Other last. Group more parts under at most four named groups, and name an unknown share "Not stated". Rates and answers that can fall in more than one part go to a bar block.',
  layout: "plot",
  minimum: { w: "{sizing.compositionBar.minimum.w}" },
  props: {
    title: text("Checkout takes a third of store staff hours", titleMeaning),
    subtitle: text("Harbor Home, all stores, 2026 · Share of 1.2M staff hours", subtitleMeaning),
    parts: rows([
      ["Checkout", 34],
      ["Stocking shelves", 27],
      ["Helping customers", 21],
      ["Other", 18],
    ]),
    focus: text(
      "Checkout",
      'text matching the part the title is about, drawn in the accent (named in bold on an ordered scale), or "" for none',
    ),
    order: partOrder,
    scale: choice(["parts", "ordered"], "parts"),
    source: sourceProperty,
  },
  variants: [],
  forms: ["direct", "key"],
  build: ({ title, subtitle, parts: given, focus, order, scale, source }, kit, form) => {
    focusIn(
      "composition-bar",
      focus,
      given.map(([name]) => name),
    )
    const { parts, note } = wholeOf("composition-bar", given, {
      most: scale === "ordered" ? rules.ordered : rules.parts,
      order,
      other: "group the rest under at most four named groups, or combine the smallest as Other",
    })
    const look = {
      insideShare: kit.number("{layout.region.compositionBar.insideShare}"),
      focus,
      unlit: parts.filter(({ name }) => name !== focus),
      keys: keysOf(parts.map(({ name }) => name)),
      steps: scale === "ordered" ? rampStepsFor(parts.length) : undefined,
    }
    const frame = chartFrame(
      "Composition bar",
      "{layout.region.body.w}",
      { title, subtitle, source },
      columnFrame("Plot", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" }, [
        plotFrame(
          "Bar",
          {
            box: originBox(0, "{layout.region.compositionBar.bar.h}"),
            sizing: { w: "fill", h: "fixed" },
            x: { kind: "linear", min: 0, max: 1 },
            y: { kind: "band", count: 1, share: 1 },
          },
          parts.flatMap((part, k) => {
            const { name, printed, from, to, share } = part
            const key = look.keys[k]!
            const lit = name === focus
            const { fill, strong } = fillOf(part, look, k)
            return [
              kit.part(
                "segment",
                {
                  name: `Segment: ${key}`,
                  ...fill,
                  on: k === 0 ? "zero" : "segment",
                  orientation: "horizontal",
                },
                { plot: { x: [from, to] } },
              ),
              ...(share < look.insideShare
                ? []
                : [
                    kit.part(
                      "value-label",
                      {
                        name: `Value: ${key}`,
                        text: printed,
                        side: "inside",
                        emphasis: lit ? "emphasised" : "default",
                        on: strong ? "accent" : "page",
                      },
                      { plot: { x: (from + to) * half, y: 0 } },
                    ),
                  ]),
            ]
          }),
        ),
        form === "direct" ? namesUnder(parts, look, kit) : keyUnder(parts, look, kit),
      ]),
      kit,
      note,
    )
    return columnFrame(
      frame.name,
      { ...frame.props, sizing: { w: "fixed", h: "hug" }, gap: "{gap.related}" },
      frame.children,
    )
  },
})

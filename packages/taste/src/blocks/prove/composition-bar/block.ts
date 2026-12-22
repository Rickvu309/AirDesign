import { advise, choice, focusIn, rows, text, keysOf, counts } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, gridFrame, originBox, plotFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { shades } from "../../../parts/index.js"
import { isStrong, rampFill, type RampStep, rampSteps } from "../../../tree/index.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"
import { type Part, partOrder, wholeOf } from "../../../families/plots/index.js"

const rules = counts({ parts: 5, focused: 6, ordered: 5, keyRow: 6 })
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
  const shade =
    shades[
      Math.max(
        0,
        unlit.findIndex((each) => each.name === part.name),
      ) %
        (shades.length + 1)
    ]
  return {
    fill: {
      emphasis: lit ? ("emphasised" as const) : ("default" as const),
      ...(lit || shade !== undefined ? { shade: shade ?? "darkest" } : { fill: "outline" as const }),
    },
    strong: lit,
  }
}

const wordsOf = ({ name, printed, share }: Part, { focus, insideShare }: Look) => {
  const thin = share < insideShare
  if (name === focus) return thin ? `**${printed} ${name}**` : `**${name}**`
  return thin ? `**${printed}** ${name}` : name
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
  const entries = parts.map((part, k) => ({
    part: "segment" as const,
    words: wordsOf(part, look),
    key: look.keys[k]!,
    label: `Name: ${look.keys[k]!}`,
    props: fillOf(part, look, k).fill,
  }))
  const rows = Array.from({ length: Math.ceil(entries.length / rules.keyRow) }, (_, at) =>
    kit.part(
      "legend",
      { spacing: "series", entries: entries.slice(at * rules.keyRow, (at + 1) * rules.keyRow) },
      { sizing: { w: "fill", h: "hug" } },
    ),
  )
  return rows.length === 1
    ? rows[0]!
    : columnFrame("Names", { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" }, rows)
}

export const compositionBar = defineBlock({
  name: "composition-bar",
  evidence: ["One total divided into categories or units"],
  purpose: "Split one total into its parts.",
  guidance:
    'Give two to five parts as shares in percent that add up to 100, six when one is the focus, five when they form an ordered scale such as age bands. A part too thin to name under its segment is named in a key. Keep a natural order such as time or size bands with order "given"; otherwise the largest part comes first and Other last. Group more parts under at most five named groups, and name an unknown share "Not stated". Rates and answers that can fall in more than one part go to a bar block.',
  layout: "plot",
  minimum: { w: "{sizing.compositionBar.minimum.w}" },
  props: {
    title: text("Checkout takes a third of store staff hours", titleMeaning),
    subtitle: text("Harbor Home, all stores, 2026: share of 1.2M staff hours", subtitleMeaning),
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
    const { parts, note } = wholeOf("composition-bar", given, { order })
    const most = scale === "ordered" ? rules.ordered : focus === "" ? rules.parts : rules.focused
    if (parts.length > most)
      advise(
        "parts",
        "block-count",
        scale === "ordered"
          ? `${String(parts.length)} parts are more than the ${String(most)} shades an ordered scale has, so they are coloured as separate parts. Combine neighbouring bands.`
          : `${String(parts.length)} parts are more than the ${String(most)} a composition bar reads well with${focus === "" ? " when none is in focus" : ""}. Combine the smallest as Other.`,
      )
    const look = {
      insideShare: kit.number("{layout.region.compositionBar.insideShare}"),
      focus,
      unlit: parts.filter(({ name }) => name !== focus),
      keys: keysOf(parts.map(({ name }) => name)),
      steps: scale === "ordered" && parts.length <= rules.ordered ? rampStepsFor(parts.length) : undefined,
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

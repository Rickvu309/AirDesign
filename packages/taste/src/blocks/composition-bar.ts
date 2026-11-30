import { blockRules, choice, focusIn, rows, text, keysOf } from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { shades } from "../parts/segment.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { type Part, partOrder, wholeOf } from "./whole.js"

const rules = blockRules({ parts: 4, ordered: 5, percent: 100, inside: 0.08 })
const half = 1 / 2
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const bar = { x: 0, y: 0, w: 0, h: "{sizing.progress}", rotation: 0, flipH: false, flipV: false } as const
const swatch = {
  x: 0,
  y: 0,
  w: "{sizing.marker.small}",
  h: "{sizing.marker.small}",
  rotation: 0,
  flipH: false,
  flipV: false,
} as const

type Look = { readonly focus: string; readonly unlit: readonly Part[]; readonly keys: readonly string[] }

const shadeOf = (name: string, { focus, unlit }: Look) => ({
  emphasis: name === focus ? ("emphasised" as const) : ("default" as const),
  shade: shades[unlit.findIndex((each) => each.name === name)] ?? "darkest",
})

const wordsOf = ({ name, printed, share }: Part, { focus }: Look) => {
  const words = share < rules.inside ? `**${printed}** ${name}` : name
  return name === focus ? `**${words}**` : words
}

function namesUnder(parts: readonly Part[], look: Look, kit: Kit): LayoutFrame {
  return {
    type: "frame",
    name: "Names",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "grid",
        columns: parts.map(({ share }) => ({ fr: share * rules.percent })),
        rows: ["hug"],
        gap: 0,
        padding: flat,
      },
    },
    children: parts.map((part, k) =>
      kit.part("label", {
        name: `Name: ${look.keys[k]!}`,
        text: wordsOf(part, look),
        size: "caption",
        align: "center",
      }),
    ),
  }
}

function keyUnder(parts: readonly Part[], look: Look, kit: Kit): LayoutFrame {
  return {
    type: "frame",
    name: "Key",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "center-left", wrap: true },
    },
    children: parts.map((part, k) => ({
      type: "frame",
      name: `Key: ${look.keys[k]!}`,
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: { mode: "row", gap: "{space.100}", padding: flat, align: "center-left" },
      },
      children: [
        kit.part(
          "segment",
          { name: `Swatch: ${look.keys[k]!}`, ...shadeOf(part.name, look) },
          { box: swatch, sizing: { w: "fixed", h: "fixed" } },
        ),
        kit.part(
          "label",
          { name: `Name: ${look.keys[k]!}`, text: wordsOf(part, look), size: "caption" },
          { sizing: { w: "hug", h: "hug" } },
        ),
      ],
    })),
  }
}

export const compositionBar = defineBlock({
  name: "composition-bar",
  need: "prove",
  purpose: "Split one total into its parts.",
  guidance:
    'Give two to four parts as shares in percent that add up to 100, five when they form an ordered scale such as age bands. Keep a natural order such as time or size bands with order "given"; otherwise the largest part comes first and Other last. Group more parts under at most four named groups, and name an unknown share "Not stated". Rates and answers that can fall in more than one part go to a bar block.',
  layout: "plot",
  minimum: { direct: blockRules({ w: 624 }), key: blockRules({ w: 624 }) },
  props: {
    title: text("Checkout takes a third of store staff hours", titleMeaning),
    subtitle: text("Store staff hours by task, 2026, % of 1.2M hours", subtitleMeaning),
    parts: rows([
      ["Checkout", 34],
      ["Stocking shelves", 27],
      ["Helping customers", 21],
      ["Other", 18],
    ]),
    focus: text("Checkout", 'text matching the part the title is about, drawn in the accent, or "" for none'),
    order: partOrder,
    scale: choice(["parts", "ordered"], "parts"),
  },
  variants: [],
  forms: ["direct", "key"],
  build: ({ title, subtitle, parts: given, focus, order, scale }, kit, form) => {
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
      focus,
      unlit: parts.filter(({ name }) => name !== focus),
      keys: keysOf(parts.map(({ name }) => name)),
    }
    const frame = chartFrame(
      "Composition bar",
      "{layout.region.body.w}",
      { title, subtitle },
      {
        type: "frame",
        name: "Plot",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
        },
        children: [
          {
            type: "frame",
            name: "Bar",
            props: {
              box: bar,
              sizing: { w: "fill", h: "fixed" },
              layout: {
                mode: "plot",
                x: { kind: "linear", min: 0, max: 1 },
                y: { kind: "band", count: 1, share: 1 },
                padding: flat,
              },
            },
            children: parts.flatMap(({ name, printed, from, to, share }, k) => {
              const key = look.keys[k]!
              const lit = name === focus
              return [
                kit.part(
                  "segment",
                  {
                    name: `Segment: ${key}`,
                    ...shadeOf(name, look),
                    on: k === 0 ? "zero" : "segment",
                    orientation: "horizontal",
                  },
                  { plot: { x: [from, to] } },
                ),
                ...(share < rules.inside
                  ? []
                  : [
                      kit.part(
                        "value-label",
                        {
                          name: `Value: ${key}`,
                          text: printed,
                          side: "inside",
                          emphasis: lit ? "emphasised" : "default",
                          on: lit ? "accent" : "page",
                        },
                        { plot: { x: (from + to) * half, y: 0 } },
                      ),
                    ]),
              ]
            }),
          },
          form === "direct" ? namesUnder(parts, look, kit) : keyUnder(parts, look, kit),
        ],
      },
      kit,
      note,
    )
    return { ...frame, props: { ...frame.props, sizing: { w: "fixed", h: "hug" } } }
  },
})

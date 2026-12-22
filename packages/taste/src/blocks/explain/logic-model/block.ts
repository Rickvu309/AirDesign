import { pastMost, itemOrder, filled, keysOf, list, text, counts } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridFrame, originBox } from "../../../tree/index.js"

const rules = counts({ entries: 4, hardMost: 24, assumptionsRow: 3 })
const advice = "Keep one model per programme. Use a pipeline for recurring work stages."

const roles = [
  ["inputs", "Inputs", "Inputs to define"],
  ["activities", "Activities", "Activities to define"],
  ["outputs", "Outputs", "Outputs to define"],
  ["outcomes", "Outcomes", "Outcome to define"],
  ["impact", "Impact", ""],
] as const

const entries = (fallback: readonly string[]) =>
  list(filled("Energy advisers"), fallback, rules.hardMost, `a list of up to four short entries. ${advice}`)

export const logicModel = defineBlock({
  name: "logic-model",
  evidence: ["Programme inputs, activities and outcomes or levels of capability"],
  purpose: "Explain how a programme’s resources and activities are expected to lead to results.",
  guidance:
    "State the expected change in the heading. Write up to four short entries per stage. Inputs are resources. Activities are the work. Outputs are the direct products or services delivered. Outcomes are the intended changes for people. Add impact only for a distinct longer-term change and put conditions the programme relies on in assumptions. For a single cause and effect, use cause and effect.",
  layout: "sequence",
  minimum: { w: "{sizing.logicModel.minimum.w}", h: "{sizing.logicModel.minimum.h}" },
  fitWidth: true,
  advice,
  props: {
    heading: filled("Retrofit grants aim to cut fuel poverty"),
    inputs: entries(["Energy advisers", "Retrofit grants"]),
    activities: entries(["Advise owners", "Fund insulation"]),
    outputs: entries(["Home energy plans", "Insulated homes"]),
    outcomes: entries(["Less heat loss", "Lower heating bills"]),
    impact: entries(["Less fuel poverty"]),
    assumptions: text("Landlords agree to the work and grant funding covers the upfront costs."),
    marker: itemOrder(),
  },
  variants: [],
  build: (props, kit, _form, width) => {
    const { marker } = props
    for (const [key, title] of roles)
      pastMost(key, props[key].length, rules.entries, { things: "entries", reads: title, fix: advice })
    const active = roles.filter(([key]) => key !== "impact" || props.impact.length > 0)
    const assumptions = props.assumptions.trim()
    const planned = 2
    const compact = (width ?? kit.number("{layout.region.body.w}")) < kit.number("{sizing.logicModel.compactBelow}")
    return gridFrame(
      "Logic model",
      {
        box: originBox("{layout.region.body.w}", "{sizing.logicModel.h}"),
        sizing: { w: "fixed", h: "hug" },
        columns: active.map(() => ({ fr: 1 })),
        rows: assumptions === "" ? ["hug", "hug", "hug"] : ["hug", "hug", "hug", "hug"],
        gap: "{space.250}",
      },
      [
        kit.part(
          "header",
          { name: "Heading", text: props.heading, size: "regular" },
          { cell: { row: 0, col: 0, colSpan: active.length } },
        ),
        kit.part(
          "header",
          { name: "Planned work", text: "Planned work", size: "smaller", emphasis: "muted" },
          { cell: { row: 1, col: 0, colSpan: planned } },
        ),
        kit.part(
          "header",
          { name: "Intended results", text: "Intended results", size: "smaller", emphasis: "emphasised" },
          { cell: { row: 1, col: planned, colSpan: active.length - planned } },
        ),
        ...active.map(([key, title, missing], col) => {
          const lines = props[key]
          const keys = keysOf(lines)
          return kit.part(
            "titled-box",
            {
              name: `Stage: ${title}`,
              title,
              size: "small",
              spacing: compact ? "list" : "compact",
              emphasis: col < planned ? "default" : "emphasised",
            },
            {
              cell: { row: 2, col },
              sizing: { w: "fill", h: "fill", minH: "{sizing.logicModel.column}" },
              children:
                lines.length === 0
                  ? [
                      kit.part("label", {
                        name: `${title}: ${missing}`,
                        text: missing,
                        size: "caption",
                        emphasis: "muted",
                      }),
                    ]
                  : lines.map((line, at) =>
                      kit.part("list-item", {
                        name: `${title}: ${keys[at]!}`,
                        marker,
                        text: line,
                        size: "caption",
                        spacing: "compact",
                        startAt: at + 1,
                      }),
                    ),
            },
          )
        }),
        ...active.slice(1).map(([, title], at) =>
          kit.part("flow-arrow", {
            name: `${active[at]![1]} → ${title}`,
            from: `Stage: ${active[at]![1]} title`,
            to: `Stage: ${title} title`,
          }),
        ),
        ...(assumptions === ""
          ? []
          : [
              kit.part(
                "titled-box",
                { name: "Assumptions", title: "Assumptions", size: "small", spacing: "compact" },
                {
                  cell: { row: rules.assumptionsRow, col: 0, colSpan: active.length },
                  children: [kit.part("label", { name: "Assumptions text", text: assumptions, size: "caption" })],
                },
              ),
            ]),
      ],
    )
  },
})

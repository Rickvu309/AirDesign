import { itemOrder, BlockPropertyError, filled, keysOf, list, text, counts } from "../block-props.js"
import { defineBlock } from "./define-block.js"
import { gridFrame, noPadding, originBox } from "../block-tree.js"

const rules = counts({ fewest: 2, most: 6, inputLimit: 20, roomyObjectives: 3 })
const vague = /^(?:to\s+)?(?:understand|know|appreciate|learn|be familiar with)\b/iu

export const learningObjectives = defineBlock({
  name: "learning-objectives",
  need: "state",
  purpose: "Tell learners what they will be able to do by the end of a lesson.",
  guidance:
    "Name the learners and when they will achieve the outcomes in the heading. Start each objective with an observable action verb. State the tool or conditions and how well learners must perform when those details matter. Give two to six distinct objectives in the same grammatical form, up to two lines each.",
  layout: "sequence",
  minimum: { w: "{sizing.learningObjectives.minimum.w}", h: "{sizing.learningObjectives.minimum.h}" },
  advice:
    "Rewrite the objectives as short learner actions or give the next lesson or phase a separate slide. Use agenda for session topics.",
  props: {
    heading: filled("By the end of this workshop, new analysts will be able to"),
    objectives: list(
      text(""),
      [
        "Find every duplicate invoice in the sales file",
        "Calculate net sales within 5% of the ledger total",
        "Explain two causes of a revenue variance using the sales file",
      ],
      rules.inputLimit,
    ),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ heading, objectives, marker }, kit) => {
    if (objectives.length < rules.fewest)
      throw new BlockPropertyError("objectives", "learning-objectives: give at least two observable learner outcomes.")
    if (objectives.length > rules.most)
      throw new BlockPropertyError(
        "objectives",
        "learning-objectives: keep up to six objectives and give the next lesson or phase a separate slide.",
      )
    const actions = objectives.map((item) => item.trim().replace(/\s+/gu, " "))
    if (new Set(actions.map((action) => action.toLowerCase())).size !== actions.length)
      throw new BlockPropertyError("objectives", "learning-objectives: give each objective a distinct outcome.")
    if (actions.some((action) => action === "" || vague.test(action)))
      throw new BlockPropertyError(
        "objectives",
        "learning-objectives: start each objective with an observable action such as find, calculate or explain. Use agenda for session topics.",
      )
    const keys = keysOf(actions)
    const inset = actions.length <= rules.roomyObjectives ? "{space.400}" : "{space.150}"
    return gridFrame(
      "Learning objectives",
      {
        box: originBox("{layout.region.learningObjectives.w}", "{layout.region.learningObjectives.h}"),
        sizing: { w: "fixed", h: "hug" },
        columns: [
          { fr: "{layout.region.learningObjectives.headingShare}" },
          { fr: "{layout.region.learningObjectives.objectiveShare}" },
        ],
        rows: ["hug"],
        gap: "{space.500}",
      },
      [
        kit.part("header", { name: "Heading", text: heading, lastWords: "together" }, { cell: { row: 0, col: 0 } }),
        kit.part(
          "rule",
          { name: "Objectives", side: "top" },
          {
            cell: { row: 0, col: 1 },
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: 0, padding: noPadding, align: "top-left" },
            children: actions.map((action, at) =>
              kit.part(
                "row",
                { name: `Outcome: ${keys[at]!}`, rule: "bottom" },
                {
                  sizing: { w: "fill", h: "hug" },
                  layout: { mode: "column", gap: 0, padding: { ...noPadding, t: inset, b: inset }, align: "top-left" },
                  children: [
                    kit.part("list-item", {
                      name: `Objective: ${keys[at]!}`,
                      text: action,
                      marker,
                      startAt: at + 1,
                      spacing: "compact",
                      size: "small",
                    }),
                  ],
                },
              ),
            ),
          },
        ),
      ],
    )
  },
})

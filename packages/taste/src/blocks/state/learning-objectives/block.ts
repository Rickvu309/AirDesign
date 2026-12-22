import { itemOrder, advise, BlockPropertyError, filled, keysOf, list, text, counts } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { columnFrame, originBox } from "../../../tree/index.js"

const rules = counts({ fewest: 2, most: 6, inputLimit: 20 })
const vague = /^(?:to\s+)?(?:understand|know|appreciate|learn|be familiar with)\b/iu

export const learningObjectives = defineBlock({
  name: "learning-objectives",
  evidence: ["Learning outcomes and planned activities"],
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
    const actions = objectives.map((item) => item.trim().replace(/\s+/gu, " "))
    if (actions.length === 0 || actions.includes(""))
      throw new BlockPropertyError("objectives", "learning-objectives: write what learners will do in every objective.")
    if (actions.length < rules.fewest)
      advise(
        "objectives",
        "block-count",
        `one objective makes a thin list; it reads best with ${String(rules.fewest)} to ${String(rules.most)}. Add another outcome learners can show, or use a statement block.`,
      )
    if (actions.length > rules.most)
      advise(
        "objectives",
        "block-count",
        `${String(actions.length)} objectives are more than the ${String(rules.most)} a lesson reads well with. Give the next lesson or phase a separate slide.`,
      )
    if (new Set(actions.map((action) => action.toLowerCase())).size !== actions.length)
      advise(
        "objectives",
        "block-form",
        "two objectives say the same thing. Give each a distinct outcome, or drop one.",
      )
    actions.forEach((action, at) => {
      if (vague.test(action))
        advise(
          `objectives.${String(at)}`,
          "block-form",
          `objective ${String(at + 1)} starts with something no one can observe. Start with an action such as find, calculate or explain, and use agenda for session topics.`,
        )
    })
    const keys = keysOf(actions)
    return columnFrame(
      "Learning objectives",
      {
        box: originBox("{layout.region.learningObjectives.w}", "{layout.region.learningObjectives.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.group}",
      },
      [
        kit.part("header", { name: "Heading", text: heading, lastWords: "together" }),
        columnFrame(
          "Objectives",
          { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" },
          actions.map((action, at) =>
            kit.part("list-item", {
              name: `Objective: ${keys[at]!}`,
              text: action,
              marker,
              startAt: at + 1,
            }),
          ),
        ),
      ],
    )
  },
})

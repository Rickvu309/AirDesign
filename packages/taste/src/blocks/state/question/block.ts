import { BlockPropertyError, filled, text, counts } from "../../../block-props.js"
import { defineBlock } from "../../define-block.js"
import { columnFrame, originBox } from "../../../block-tree.js"

const rules = counts({ words: 12 })

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length
const asks = (said: string) => (said.match(/\?/gu) ?? []).length

export const question = defineBlock({
  name: "question",
  need: "state",
  evidence: ["One opening claim or question"],
  purpose: "Put one question in large type.",
  guidance:
    'Ask one open question (what, how, why, which) in the audience\'s own words, ten words or fewer, ending with a question mark. A follow-up line, smaller and beneath it, may carry the context; leave it "" to drop it. Give a section number as the lead when the deck numbers its sections. Several questions with their answers belong in questions-and-answers.',
  layout: "sequence",
  minimum: { w: "{sizing.question.minimum.w}" },
  props: {
    lead: text("", 'a small lead above the question, such as the section number, or ""'),
    question: filled("What would double our exports by 2030?", "one question, ending with a question mark"),
    followUp: text(
      "We asked 40 exporters what stands in their way",
      'one smaller line of context beneath the question, or ""',
    ),
  },
  variants: [],
  build: ({ lead, question: asked, followUp }, kit) => {
    const words = asked.trim()
    if (!words.endsWith("?") || asks(words) > 1 || asks(followUp) > 0)
      throw new BlockPropertyError(
        asks(followUp) > 0 ? "followUp" : "question",
        "question: ask exactly one question, ending with a question mark. Several questions with answers belong in questions-and-answers.",
      )
    if (wordsIn(words) > rules.words)
      throw new BlockPropertyError(
        "question",
        "question: cut the question to about ten words and move the context to followUp, beneath it. The type stays large.",
      )
    return columnFrame(
      "Question",
      { box: originBox("{layout.region.reading.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{space.400}" },
      [
        ...(lead.trim() === "" ? [] : [kit.part("kicker", { name: "Lead", text: lead.trim() })]),
        kit.part("header", { name: "Asked", text: words, size: "large", lastWords: "together" }),
        ...(followUp.trim() === ""
          ? []
          : [kit.part("label", { name: "Follow-up", text: followUp.trim(), emphasis: "muted" })]),
      ],
    )
  },
})

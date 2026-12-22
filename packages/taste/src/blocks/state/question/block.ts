import { advise, filled, text, counts } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { columnFrame, originBox } from "../../../tree/index.js"

const rules = counts({ words: 12 })

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length
const asks = (said: string) => (said.match(/\?/gu) ?? []).length

export const question = defineBlock({
  name: "question",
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
    if (!words.endsWith("?"))
      advise(
        "question",
        "block-form",
        "the question does not end with a question mark. Ask it as a question, or put a claim in a statement block.",
      )
    if (asks(words) > 1)
      advise(
        "question",
        "block-form",
        `this asks ${String(asks(words))} questions, and the block reads best with one. Keep the one that frames the section; several questions with answers belong in questions-and-answers.`,
      )
    if (asks(followUp) > 0)
      advise(
        "followUp",
        "block-form",
        "the follow-up asks a second question, and the block reads best with one. Use the line for context, or put both questions in questions-and-answers.",
      )
    if (wordsIn(words) > rules.words)
      advise(
        "question",
        "block-words",
        `the question has ${String(wordsIn(words))} words, and it reads best at about ten. Move the context to followUp, beneath it.`,
      )
    return columnFrame(
      "Question",
      { box: originBox("{layout.region.reading.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{space.400}" },
      [
        ...(lead.trim() === "" ? [] : [kit.part("kicker", { name: "Lead", text: lead.trim() })]),
        kit.part("header", { name: "Asked", text: words, size: "feature", lastWords: "together" }),
        ...(followUp.trim() === ""
          ? []
          : [kit.part("label", { name: "Follow-up", text: followUp.trim(), emphasis: "muted" })]),
      ],
    )
  },
})

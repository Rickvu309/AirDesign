import { dataBlock, inNeed } from "../../families/kit/index.js"
import { assumptions } from "../../blocks/state/assumptions/block.js"
import { calloutBox } from "../../blocks/state/callout-box/block.js"
import { definition } from "../../blocks/state/definition/block.js"
import { disclaimer } from "../../blocks/state/disclaimer/block.js"
import { findingsAndImplications } from "../../blocks/state/findings-and-implications/block.js"
import { glossary } from "../../blocks/state/glossary/block.js"
import { headlineNumber } from "../../blocks/state/headline-number/block.js"
import { hypothesis } from "../../blocks/state/hypothesis/block.js"
import { learningObjectives } from "../../blocks/state/learning-objectives/block.js"
import { list } from "../../blocks/state/list/block.js"
import { messageWithSupport } from "../../blocks/state/message-with-support/block.js"
import { principles } from "../../blocks/state/principles/block.js"
import { problemAndSolution } from "../../blocks/state/problem-and-solution/block.js"
import { question } from "../../blocks/state/question/block.js"
import { questionsAndAnswers } from "../../blocks/state/questions-and-answers/block.js"
import { quizQuestion } from "../../blocks/state/quiz-question/block.js"
import { recommendation } from "../../blocks/state/recommendation/block.js"
import { references } from "../../blocks/state/references/block.js"
import { situationComplicationResolution } from "../../blocks/state/situation-complication-resolution/block.js"
import statement from "../../blocks/state/statement/block.json" with { type: "json" }
import { summaryBox } from "../../blocks/state/summary-box/block.js"
import { takeaways } from "../../blocks/state/takeaways/block.js"
import { textColumns } from "../../blocks/state/text-columns/block.js"
import { theAsk } from "../../blocks/state/the-ask/block.js"
import { themes } from "../../blocks/state/themes/block.js"

export const state = inNeed("state", [
  assumptions,
  calloutBox,
  definition,
  disclaimer,
  findingsAndImplications,
  glossary,
  headlineNumber,
  hypothesis,
  learningObjectives,
  list,
  messageWithSupport,
  principles,
  problemAndSolution,
  question,
  questionsAndAnswers,
  quizQuestion,
  recommendation,
  references,
  situationComplicationResolution,
  dataBlock(statement),
  summaryBox,
  takeaways,
  textColumns,
  theAsk,
  themes,
])

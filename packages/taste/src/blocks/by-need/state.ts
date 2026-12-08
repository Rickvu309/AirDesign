import { inNeed } from "../define-block.js"
import { assumptions } from "../state/assumptions/block.js"
import { calloutBox } from "../state/callout-box/block.js"
import { definition } from "../state/definition/block.js"
import { disclaimer } from "../state/disclaimer/block.js"
import { findingsAndImplications } from "../state/findings-and-implications/block.js"
import { glossary } from "../state/glossary/block.js"
import { hypothesis } from "../state/hypothesis/block.js"
import { learningObjectives } from "../state/learning-objectives/block.js"
import { list } from "../state/list/block.js"
import { messageWithSupport } from "../state/message-with-support/block.js"
import { principles } from "../state/principles/block.js"
import { problemAndSolution } from "../state/problem-and-solution/block.js"
import { question } from "../state/question/block.js"
import { questionsAndAnswers } from "../state/questions-and-answers/block.js"
import { quizQuestion } from "../state/quiz-question/block.js"
import { recommendation } from "../state/recommendation/block.js"
import { references } from "../state/references/block.js"
import { situationComplicationResolution } from "../state/situation-complication-resolution/block.js"
import { statement } from "../state/statement/block.js"
import { summaryBox } from "../state/summary-box/block.js"
import { takeaways } from "../state/takeaways/block.js"
import { textColumns } from "../state/text-columns/block.js"
import { theAsk } from "../state/the-ask/block.js"
import { themes } from "../state/themes/block.js"

export const state = inNeed("state", [
  assumptions,
  calloutBox,
  definition,
  disclaimer,
  findingsAndImplications,
  glossary,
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
  statement,
  summaryBox,
  takeaways,
  textColumns,
  theAsk,
  themes,
])

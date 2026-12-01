import { assumptions } from "../assumptions.js"
import { calloutBox } from "../callout-box.js"
import { definition } from "../definition.js"
import { findingsAndImplications } from "../findings-and-implications.js"
import { hypothesis } from "../hypothesis.js"
import { list } from "../list.js"
import { messageWithSupport } from "../message-with-support.js"
import { principles } from "../principles.js"
import { problemAndSolution } from "../problem-and-solution.js"
import { question } from "../question.js"
import { questionsAndAnswers } from "../questions-and-answers.js"
import { recommendation } from "../recommendation.js"
import { situationComplicationResolution } from "../situation-complication-resolution.js"
import { statement } from "../statement.js"
import { takeaways } from "../takeaways.js"
import { textColumns } from "../text-columns.js"
import { theAsk } from "../the-ask.js"
import { themes } from "../themes.js"

export const state = {
  assumptions,
  "callout-box": calloutBox,
  definition,
  "findings-and-implications": findingsAndImplications,
  hypothesis,
  list,
  "message-with-support": messageWithSupport,
  principles,
  "problem-and-solution": problemAndSolution,
  question,
  "questions-and-answers": questionsAndAnswers,
  recommendation,
  "situation-complication-resolution": situationComplicationResolution,
  statement,
  takeaways,
  "text-columns": textColumns,
  "the-ask": theAsk,
  themes,
}

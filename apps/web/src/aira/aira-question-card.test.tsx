import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { airaCopy, personAskCopy } from "@/copy/aira-copy"
import { AiraQuestionCard } from "./aira-question"

const question = {
  question: 'Copy words from 5 decks into "Team update", which 3 other people can see?',
  options: [personAskCopy.copyYes, personAskCopy.copyNo],
}
const detail = 'From "Copy words", which only you can see; "‮Don\'t copy", which only you can see; and 3 more.'

it("asks one question with the decks beneath it as its description, and only the two answers", () => {
  const html = renderToStaticMarkup(
    <AiraQuestionCard step={{ kind: "question", id: "q", question, held: true, detail }} onAnswer={() => undefined} />,
  )
  const labelled = /aria-labelledby="([^"]+)"/.exec(html)?.[1]
  const described = /aria-describedby="([^"]+)"/.exec(html)?.[1]
  expect(html.match(/role="group"/g)).toHaveLength(1)
  expect(html).toContain(`<p id="${String(labelled)}"`)
  expect(html).toContain(`<p id="${String(described)}"`)
  expect(html.match(/<button/g)).toHaveLength(2)
  expect(html).not.toContain(airaCopy.useJudgment)
})

it("adds no description to a question about one deck", () => {
  const html = renderToStaticMarkup(
    <AiraQuestionCard step={{ kind: "question", id: "q", question, held: true }} onAnswer={() => undefined} />,
  )
  expect(html).not.toContain("aria-describedby")
  expect(html).not.toContain("data-aira-question-detail")
})

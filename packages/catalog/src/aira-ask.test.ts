import { expect, it } from "vitest"
import { airaAskTool, readAiraQuestion } from "./aira-ask.js"
import { airaTools, readTurn } from "./aira-turn.js"

const question = { question: "Who will see the deck?", options: ["The board", "The product team"] }

it("advertises the browser question and reads it in model history", () => {
  const call = { type: "tool_use", id: "question", name: airaAskTool.name, input: question }
  const messages = [
    { role: "user", content: "Make a review deck" },
    { role: "assistant", content: [call] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: call.id, content: "The board" }] },
  ]
  expect(airaTools).toContain(airaAskTool)
  expect(readTurn({ deck: "board", messages }).ok).toBe(true)
})

it("takes two to four distinct short choices", () => {
  expect(readAiraQuestion(question)).toEqual(question)
  for (const options of [[], ["One"], ["One", ""], ["One", " one "], ["One", "Two", "Three", "Four", "Five"]]) {
    expect(readAiraQuestion({ ...question, options })).toBeUndefined()
  }
  expect(readAiraQuestion({ ...question, question: " " })).toBeUndefined()
})

import { expect, it } from "vitest"
import { airaChat, askAira } from "./aira-loop"
import { call, deck, ended, scripted } from "./testing/aira-loop-script"

const question = { question: "Who will see the deck?", options: ["The board", "The product team"] }
const asking = call("question", "airdesign_ask", question)
const done = { type: "text", text: "I'll lead with the decision." } as const

it("waits for a person, resumes with their answer and refuses a second question", async () => {
  const link = scripted(
    [{ lines: [ended([asking])] }, { lines: [ended([{ ...asking, id: "again" }])] }, { lines: [ended([done])] }],
    [],
  )
  let shown!: (answer: (text: string) => void) => void
  const questionReady = new Promise<(text: string) => void>((resolve) => {
    shown = resolve
  })
  const pending = askAira(airaChat(deck), "Make a review deck", {
    product: "deck",
    signal: new AbortController().signal,
    fetch: link.send,
    show: () => undefined,
    question: (_, answer) => shown(answer),
  })
  const answer = await Promise.race([
    questionReady,
    pending.then(() => {
      throw new Error("Aira finished before asking a question")
    }),
  ])
  expect(link.turnsSent()).toHaveLength(1)
  answer("The board")
  const chat = await pending
  expect(link.toolsSent()).toEqual([])
  expect(link.turnsSent()[1]?.at(-1)).toEqual({
    role: "user",
    content: [{ type: "tool_result", tool_use_id: "question", content: "The board" }],
  })
  expect(link.turnsSent()[2]?.at(-1)).toMatchObject({
    content: [{ type: "tool_result", tool_use_id: "again", is_error: true }],
  })
  expect(chat.exchanges[0]?.steps).toContainEqual({ kind: "question", id: "question", question, answer: "The board" })
})

it("stops while waiting for a person and sends no further model turn", async () => {
  const link = scripted([{ lines: [ended([asking])] }], [])
  const controller = new AbortController()
  const pending = askAira(airaChat(deck), "Make a review deck", {
    product: "deck",
    signal: controller.signal,
    fetch: link.send,
    show: () => undefined,
    question: () => controller.abort(),
  })
  const chat = await pending
  expect(chat.exchanges[0]?.end).toBe("stopped")
  expect(chat.answers).toMatchObject([{ tool_use_id: "question", is_error: true }])
  expect(link.turnsSent()).toHaveLength(1)
})

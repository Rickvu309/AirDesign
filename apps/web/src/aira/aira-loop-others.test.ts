import { expect, it } from "vitest"
import { airaChat } from "./aira-loop"
import { asking, call, deck, edit, editCall, edited, ended, scripted, stop } from "./testing/aira-loop-script"

it("keeps edits to other files apart from this file's, newest last, and closes each on its own file", async () => {
  const other = (at: string, rev: number, runId: string) => ({
    structuredContent: { ok: true, deck: at, rev, runId },
  })
  const calls = ["call_1", "call_2", "call_3"].map((id) => call(id, edit, { script: "createDeck()" }))
  const link = scripted(
    [{ lines: [ended([editCall, ...calls])] }, { lines: [ended([{ type: "text", text: "Done" }])] }],
    [edited, other("story", 3, "run-2"), other("wide", 3, "run-3"), other("story", 4, "run-2")],
  )
  const { done } = await asking(airaChat(deck), "Every size", link)
  expect(done.exchanges[0]).toMatchObject({
    runs: ["run-1"],
    others: [
      { deck: "wide", run: "run-3", rev: 3 },
      { deck: "story", run: "run-2", rev: 4 },
    ],
  })
  const stops = link.sent.flatMap(({ body }) => {
    const params = body.params as { name: string; arguments: unknown } | undefined
    return params?.name === stop ? [params.arguments] : []
  })
  expect(stops).toEqual([
    { deck, runId: "run-1" },
    { deck: "wide", runId: "run-3" },
    { deck: "story", runId: "run-2" },
  ])
})

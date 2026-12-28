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

it("counts an earlier request she takes back as no change of this one, and her own as undone", async () => {
  const landed = (runId: string, rev: number) => ({ structuredContent: { ok: true, deck, rev, runId } })
  const said = { lines: [ended([{ type: "text", text: "It is back" }])] }
  const back = (id: string, runId: string, redo?: true) =>
    call(id, "airdesign_undo_run", { deck, runId, ...(redo === undefined ? {} : { redo }) })
  const earlier = scripted(
    [{ lines: [ended([back("call_1", "run-0"), call("call_2", stop, { deck, runId: "run-0" })])] }, said],
    [landed("run-0", 4), landed("run-0", 4)],
  )
  const { done } = await asking(airaChat(deck), "Go back to how it was", earlier)
  expect(done.exchanges[0]).toMatchObject({ end: "done", runs: [], steps: [{ state: "done" }, { state: "done" }] })

  const again = scripted([{ lines: [ended([back("call_1", "run-0", true)])] }, said], [landed("run-0", 5)])
  const { done: redone } = await asking(airaChat(deck), "Bring it back", again)
  expect(redone.exchanges[0]?.runs).toEqual(["run-0"])

  const own = scripted([{ lines: [ended([editCall, back("call_2", "run-1")])] }, said], [edited, landed("run-1", 5)])
  const { done: both } = await asking(airaChat(deck), "Try it and take it back", own)
  expect(both.exchanges[0]?.runs).toEqual(["run-1"])
})

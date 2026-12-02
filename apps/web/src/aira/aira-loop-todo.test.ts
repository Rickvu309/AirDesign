import { describe, expect, it } from "vitest"
import { airaChat } from "./aira-loop"
import {
  asking,
  call,
  deck,
  edit,
  editCall,
  edited,
  ended,
  read,
  said,
  scripted,
  stop,
} from "./testing/aira-loop-script"

describe("Aira's Todo", () => {
  it("shows the model's whole Todo before editing and advances it one task at a time", async () => {
    const tasks = ["Retitle the opening", "Check the last slide"]
    const plan = (id: string, completed: number) => call(id, "airdesign_todo", { tasks, completed })
    const link = scripted(
      [
        { lines: [ended([plan("plan", 0)])] },
        { lines: [ended([editCall])] },
        { lines: [ended([plan("advance", 1)])] },
        { lines: [ended([call("check", read, { deck })])] },
        { lines: [ended([plan("finish", 2)])] },
        { lines: [said("Done"), ended([{ type: "text", text: "Done" }])] },
      ],
      [edited, { text: "The last slide looks good." }],
    )
    const { done, shown } = await asking(airaChat(deck), "Revise the whole deck", link)
    const exchanges = shown.map((chat) => chat.exchanges[0])
    expect(exchanges.find((exchange) => exchange?.steps.length === 0 && exchange.todo !== undefined)).toMatchObject({
      todo: { tasks, completed: 0 },
    })
    expect(exchanges).toContainEqual(expect.objectContaining({ todo: { tasks, completed: 1 } }))
    expect(done.exchanges[0]).toMatchObject({ todo: { tasks, completed: 2 }, end: "done", runs: ["run-1"] })
    expect(done.exchanges[0]?.steps.map((step) => step.kind === "tool" && step.name)).toEqual([edit, read, false])
    expect(link.turnsSent()[1]?.at(-1)).toMatchObject({
      content: [{ type: "tool_result", tool_use_id: "plan" }],
    })
    expect(link.toolsSent()).toEqual([edit, read, stop])
  })

  it("keeps the visible Todo when the model tries to skip an unfinished task", async () => {
    const tasks = ["Retitle the opening", "Check the last slide"]
    const link = scripted(
      [
        { lines: [ended([call("plan", "airdesign_todo", { tasks, completed: 0 })])] },
        { lines: [ended([call("skip", "airdesign_todo", { tasks, completed: 2 })])] },
        { lines: [ended([{ type: "text", text: "Paused." }])] },
      ],
      [],
    )
    const { done } = await asking(airaChat(deck), "Revise the whole deck", link)
    expect(done.exchanges[0]).toMatchObject({ todo: { tasks, completed: 0 } })
    expect(link.turnsSent()[2]?.at(-1)).toMatchObject({
      content: [{ tool_use_id: "skip", is_error: true }],
    })
    expect(link.toolsSent()).toEqual([])
  })

  it("does not open Todo from a tool block in a turn that never finishes", async () => {
    const link = scripted([{ lines: [{ type: "tool", id: "plan", name: "airdesign_todo" }] }], [])
    const { done } = await asking(airaChat(deck), "Revise the whole deck", link)
    expect(done.exchanges[0]).toMatchObject({ end: "failed", steps: [] })
    expect(done.exchanges[0]).not.toHaveProperty("todo")
    expect(link.toolsSent()).toEqual([])
  })
})

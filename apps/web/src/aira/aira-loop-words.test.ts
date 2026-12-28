import type { ReplyBlock } from "@airdesign/catalog"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { airaChat } from "./aira-loop"
import { asking, call, deck, editCall, ended, said, scripted, stop } from "./testing/aira-loop-script"

const text = (words: string) => ({ type: "text" as const, text: words })
const start = ({ id, name }: typeof editCall) => ({ type: "tool-start", id, name })
const cut = (content: readonly ReplyBlock[]) => ({ ...ended(content), stop: "max_tokens" })
const thought = { type: "thinking", thinking: "", signature: "seen" } as const
const quiet = call("quiet", stop, { deck, runId: "run-1" })
const unread = call("unread", "airdesign_ask", {})
const brief = { audience: "Board", answer: "Growth is on plan", style: "Quiet" }
const rows = [
  { key: "s1", job: "results", title: "Revenue is on plan" },
  { key: "s2", job: "drivers", title: "Renewals drove growth" },
]
const plan = { lines: [ended([call("plan", "airdesign_plan", { brief, rows })])] }

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

async function shown(turns: Parameters<typeof scripted>[0]) {
  const talk = asking(airaChat(deck), "Go", scripted(turns, []))
  await vi.runAllTimersAsync()
  const { done } = await talk
  return done.exchanges.at(-1)?.steps.flatMap((step) => (step.kind === "text" ? [step.text] : []))
}

const last = (words: string) => ({ lines: [said(words), ended([text(words)])] })
const begun = { lines: [said("The tree is"), cut([text("The tree is")])] }

it.each([
  [
    "after a step in the same reply, and in the next reply",
    [
      { lines: [said("It is "), said("done."), start(quiet), said("Look."), ended([text("It is done."), quiet])] },
      last("Play it."),
    ],
    ["It is done.", "Look.", "Play it."],
  ],
  [
    "after a reply that was cut inside a step",
    [{ lines: [said("The title."), start(editCall), cut([text("The title.")])] }, last("The chart.")],
    ["The title.", "The chart."],
  ],
  [
    "after a reply that dropped and came again",
    [
      { lines: [said("First."), start(unread), ended([text("First."), unread])] },
      { lines: [said("Pla")], then: "drop" as const },
      last("Play it."),
    ],
    ["First.", "Play it."],
  ],
])("starts a new paragraph %s", async (_when, turns, words) => {
  expect(await shown(turns)).toEqual(words)
})

it.each([
  ["", [begun, last(" bigger.")]],
  [" when the next reply drops", [begun, { lines: [said(" big"), start(editCall)], then: "drop" }, last(" bigger.")]],
  [" when the next reply holds only thoughts", [begun, { lines: [cut([thought])] }, last(" bigger.")]],
  [" beside a plan", [plan, begun, last(" bigger.")]],
] as const)("goes on in the same paragraph after a cut%s", async (_when, turns) => {
  expect(await shown(turns)).toEqual(["The tree is bigger."])
})

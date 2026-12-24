import { readTurn, type Run } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { readSavedChat, restoredChat, savedChat } from "./aira-history"
import { airaChat, type AiraExchange } from "./aira-loop"
import { resumableRun, resumeAira } from "./aira-resume"
import { call, deck, ended, scripted } from "./testing/aira-loop-script"

const run: Run = {
  brief: { audience: "Board", answer: "Grow renewals", style: "Quiet" },
  rows: [
    { key: "s1", title: "Renewals rose", job: "Evidence", state: "done", slide: "s:256", attempts: 0, looked: true },
    { key: "s2", title: "Expand onboarding", job: "Next step", state: "planned", attempts: 0, looked: false },
    {
      key: "s3",
      title: "Margin outlook",
      job: "Forecast",
      state: "left",
      reason: "Missing data",
      attempts: 0,
      looked: false,
    },
    { key: "s4", title: "Watch churn", job: "Risk", state: "checking", slide: "s:259", attempts: 1, looked: false },
  ],
}
const asked = "Make a board deck from the renewal data."
const working: AiraExchange = { asked, end: "working", run, steps: [], runs: ["run-1"] }
const chat = { ...airaChat(deck), exchanges: [working] }

it("offers unfinished work after restoring an interrupted chat, including after saving it again", () => {
  const at = { id: "chat-1", started: 1, updated: 2 }
  const restored = restoredChat(savedChat(chat, at))
  const saved = readSavedChat(savedChat(restored, at), deck)
  expect(resumableRun(saved?.exchanges.at(-1))).toMatchObject({ run, left: 2 })
  expect(resumableRun(working)).toBeUndefined()
  expect(resumableRun({ ...working, end: "stopped" })).toBeUndefined()
})

it("offers only interrupted Runs with unfinished rows", () => {
  for (const end of ["connection-lost", "overloaded"] as const) {
    expect(resumableRun({ ...working, end })?.left).toBe(2)
    expect(
      resumableRun({
        ...working,
        end,
        run: { ...run, rows: run.rows.filter((row) => row.state === "done" || row.state === "left") },
      }),
    ).toBeUndefined()
  }
  for (const end of ["failed", "done", "out-of-usage", "undone"] as const) {
    expect(resumableRun({ ...working, end })).toBeUndefined()
  }
})

it("continues the same exchange with the first unfinished row and preserves completed rows and edit history", async () => {
  const link = scripted(
    [
      { lines: [ended([call("s2", "airdesign_plan", { leave: "s2", reason: "No onboarding evidence" })])] },
      { lines: [ended([call("s4", "airdesign_plan", { leave: "s4", reason: "No churn evidence" })])] },
      { lines: [ended([{ type: "text", text: "Done" }])] },
    ],
    [],
  )
  const restored = restoredChat(savedChat(chat, { id: "chat-1", started: 1, updated: 2 }))
  const done = await resumeAira(restored, {
    product: "deck",
    signal: new AbortController().signal,
    fetch: link.send,
    show: () => undefined,
  })
  expect(done.exchanges).toEqual([expect.objectContaining({ asked, end: "done", runs: ["run-1"] })])
  expect(done.exchanges[0]?.run?.rows).toMatchObject([
    run.rows[0]!,
    { key: "s2", state: "left", reason: "No onboarding evidence" },
    run.rows[2]!,
    { key: "s4", state: "left", reason: "No churn evidence" },
  ])
  expect(link.turnsSent()[0]?.[0]).toEqual({ role: "user", content: asked })
  expect(link.turnsSent()[0]?.at(-1)).toEqual({
    role: "user",
    content: [
      {
        type: "text",
        text: expect.stringMatching(/Inspect the saved deck before making changes[\s\S]*Start with.*"s2"/),
      },
      {
        type: "text",
        text: expect.stringMatching(/Slide outline[\s\S]*\["s1","\+","s:256"\][\s\S]*Current row: "s2"/),
      },
    ],
  })
})

it("preserves a full-length request when the chat has only its visible history and its Run", async () => {
  const asked = "a".repeat(8_000)
  const link = scripted([{ lines: [ended([{ type: "text", text: "Done" }])] }, { status: 502, body: {} }], [])
  await resumeAira(
    { ...chat, exchanges: [{ ...working, asked, end: "overloaded" }] },
    { product: "deck", signal: new AbortController().signal, fetch: link.send, show: () => undefined },
  )
  expect(readTurn(link.sent[0]?.body).ok).toBe(true)
  expect(link.turnsSent()[0]?.[0]).toEqual({ role: "user", content: asked })
})

it("resumes a file-only request without model history and retains its selection", async () => {
  const link = scripted([{ status: 502, body: {} }], [])
  const exchange: AiraExchange = {
    ...working,
    asked: "",
    files: [{ name: "Renewals.csv", bytes: 30, kind: "document" }],
    target: { label: "Slide 2", slides: ["s:257"], layers: [] },
    end: "connection-lost",
  }
  await resumeAira(
    { ...chat, exchanges: [exchange] },
    { product: "deck", signal: new AbortController().signal, fetch: link.send, show: () => undefined },
  )
  expect(readTurn(link.sent[0]?.body).ok).toBe(true)
  expect(link.turnsSent()[0]?.[0]).toMatchObject({
    role: "user",
    content: [
      { type: "text", text: expect.stringContaining('"s:257"') },
      { type: "text", text: expect.stringContaining("source files") },
    ],
  })
})

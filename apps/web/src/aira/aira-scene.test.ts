import type { Run } from "@airdesign/catalog"
import { expect, test } from "vitest"
import type { AiraChat, AiraExchange } from "@/aira/aira-chat"
import { airaScene } from "@/aira/aira-scene"

const chat = (...exchanges: readonly AiraExchange[]): AiraChat => ({
  deck: "deck",
  history: [],
  answers: [],
  exchanges,
  usage: null,
})
const exchange = (fields: Partial<AiraExchange> = {}): AiraExchange => ({
  asked: "Add a chart",
  steps: [],
  end: "working",
  runs: [],
  ...fields,
})
const run = (...states: readonly Run["rows"][number]["state"][]): Run => ({
  brief: { audience: "Board", answer: "On plan", style: "Quiet" },
  rows: states.map((state, index) => ({
    key: String(index),
    job: "results",
    title: "Results",
    state,
    attempts: 0,
    looked: false,
  })),
})
const mood = (fields: Partial<AiraExchange>, activity?: Parameters<typeof airaScene>[1], answering = false) =>
  airaScene(chat(exchange(fields)), activity, answering, "").mood

test("an empty chat is home", () => {
  expect(airaScene(chat(), undefined, false, "Hi")).toMatchObject({ mood: "home", requests: 0, draft: "Hi" })
})

test("a working request follows what Aira does now", () => {
  expect(mood({})).toBe("think")
  expect(mood({}, { phase: "writing" })).toBe("write")
  expect(mood({}, { phase: "tool", tool: "one" })).toBe("work")
  expect(mood({}, { phase: "reconnecting" })).toBe("lost")
  expect(mood({ run: run("planned") }, { phase: "tool", tool: "one" }, true)).toBe("ask")
})

test("a plan keeps Aira at its slide while the model thinks", () => {
  expect(mood({ run: run("done", "planned") }, { phase: "next" })).toBe("work")
  expect(mood({ run: run("checking", "planned") }, { phase: "next" })).toBe("check")
  expect(mood({ run: run("done", "left") }, { phase: "next" })).toBe("think")
})

test("each end has one mood, and every end that is no success and no stop is a failure", () => {
  expect(mood({ end: "done" })).toBe("done")
  expect(mood({ end: "stopped" })).toBe("stopped")
  expect(mood({ end: "undone" })).toBe("stopped")
  for (const end of ["failed", "overloaded", "connection-lost", "out-of-usage"] as const)
    expect(mood({ end })).toBe("failed")
})

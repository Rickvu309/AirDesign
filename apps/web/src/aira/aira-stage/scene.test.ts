import { expect, test } from "vitest"
import { cuesBetween, type Scene } from "./scene"

const home: Scene = { mood: "home", requests: 0, opening: "", asked: "", draft: "", rows: [] }
const rows = (...states: readonly Scene["rows"][number]["state"][]) =>
  states.map((state, index) => ({ key: `row-${String(index)}`, state }))
const thinking: Scene = { ...home, mood: "think", requests: 1, opening: "Add a chart", asked: "Add a chart" }
const building: Scene = { ...thinking, mood: "work", rows: rows("planned", "planned") }

test("a sent request is caught word by word, and nothing else interrupts the catch", () => {
  expect(cuesBetween({ ...home, draft: "Add a chart" }, thinking)).toEqual([{ act: "catch", text: "Add a chart" }])
})

test("the same scene again asks for nothing", () => {
  expect(cuesBetween(building, { ...building })).toEqual([])
})

test("words typed between requests are followed, words typed while Aira works are not", () => {
  const done: Scene = { ...thinking, mood: "done" }
  expect(cuesBetween(done, { ...done, draft: "N" })).toEqual([{ act: "type" }])
  expect(cuesBetween(thinking, { ...thinking, draft: "N" })).toEqual([])
  const asking: Scene = { ...thinking, mood: "ask" }
  expect(cuesBetween(asking, { ...asking, draft: "N" })).toEqual([{ act: "type" }])
})

test("a plan starts its first slide, and a checked slide goes up before the next one starts", () => {
  expect(cuesBetween(thinking, building)).toEqual([{ act: "work", row: 0 }])
  expect(cuesBetween(building, { ...building, mood: "check", rows: rows("checking", "planned") })).toEqual([
    { act: "check", row: 0 },
  ])
  expect(
    cuesBetween(
      { ...building, mood: "check", rows: rows("checking", "planned") },
      { ...building, rows: rows("done", "planned") },
    ),
  ).toEqual([
    { act: "send", row: 0, last: false },
    { act: "work", row: 1 },
  ])
})

test("the last slide is marked last, also when another row was left out", () => {
  const before: Scene = { ...building, mood: "check", rows: rows("left", "checking") }
  expect(cuesBetween(before, { ...before, mood: "think", rows: rows("left", "done") })).toEqual([
    { act: "send", row: 1, last: true },
    { act: "think" },
  ])
})

test("a request that ends says how it ended", () => {
  for (const mood of ["done", "stopped", "failed"] as const)
    expect(cuesBetween(thinking, { ...thinking, mood })).toEqual([{ act: mood }])
})

test("a new chat goes home, and an older chat settles with no show", () => {
  const done: Scene = { ...thinking, mood: "done" }
  expect(cuesBetween(done, home)).toEqual([{ act: "hello" }])
  expect(cuesBetween(done, { ...done, opening: "Draft a plan", asked: "Draft a plan" })).toEqual([{ act: "settle" }])
  expect(cuesBetween(home, { ...done, requests: 3 })).toEqual([{ act: "settle" }])
})

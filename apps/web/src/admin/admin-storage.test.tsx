import type { AdminStorage, AdminStorageSignals } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { sampleOverview, sampleServicesWaiting, sampleStorage, sampleStorageSignalsFirst } from "./admin-sample"
import { storageGrowth } from "./admin-storage-growth"
import { act } from "react"
import { button, click, held, loader, show, text, window } from "./testing/admin-dom"

const path = "/admin/storage"
const reading = (day: string, database: number) => ({
  at: `${day}T09:00:00Z`,
  database,
  edits: 1,
  layers: 1,
  originals: 1,
})

it("shows what fills the database, who stores most and the events against the allowance", async () => {
  const { load } = loader(sampleOverview)
  await show(load, path)
  expect(window.document.querySelector("nav [aria-current]")?.textContent).toBe("Storage")
  for (const words of [
    "Edit history13,940 rows243 MB",
    "Edits undo can’t reach",
    "182 MB",
    "+181 MB since 16 Dec",
    "2.7% of the 2,000,000 free each month",
    "thread_delay19,335",
  ])
    expect(text()).toContain(words)
  expect(window.document.querySelector("a[href='/admin/people/ana%40example.com']")?.textContent).toBe("Ana Ruiz")
  expect([...window.document.querySelectorAll("main button")]).toEqual([])
})

it("shows the count while PostHog is still asked, and asks it for storage only after the overview's own question", async () => {
  const overview = held<never>()
  const { asked, load } = loader(sampleOverview, undefined, undefined, sampleServicesWaiting)
  await show({ ...load, service: () => overview.promise }, path)
  expect(text()).toContain("349 MB")
  expect(text()).toContain("checking earlier readings")
  expect(asked).not.toContain("storage signals")
  await act(async () => overview.answer(undefined))
  expect(asked).toContain("storage signals")
})

it("says there is no earlier reading on the first day", async () => {
  const { load } = loader(sampleOverview)
  const first = sampleStorageSignalsFirst.source as AdminStorageSignals
  await show({ ...load, storageSignals: async () => first }, path)
  expect(text()).toContain("no earlier reading yet")
  expect(text()).toContain("so growth shows from tomorrow")
  expect(window.document.querySelectorAll("[data-day-bar]")).toHaveLength(0)
})

it("keeps the count when PostHog cannot be reached, and asks again on Try again", async () => {
  const { load } = loader(sampleOverview)
  let asks = 0
  await show({ ...load, storageSignals: async () => void (asks += 1) }, path)
  expect(text()).toContain("349 MB")
  expect(text()).toContain("AirDesign couldn't check PostHog")
  expect(text()).toContain("Couldn’t read this from PostHog")
  await act(async () => click(button("Try again")))
  expect(asks).toBe(2)
})

it("says PostHog isn't connected when it has no key", async () => {
  const { load } = loader(sampleOverview)
  await show({ ...load, storageSignals: async () => ({ state: "off", settings: ["POSTHOG_READ_KEY"] }) }, path)
  expect(text()).toContain("PostHog isn’t connected")
  expect(text()).not.toContain("Couldn’t read this from PostHog")
})

it("says a count that failed was stopped, and counts again on Try again", async () => {
  const { load } = loader(sampleOverview)
  const answers: (AdminStorage | undefined)[] = [undefined, sampleStorage]
  await show({ ...load, storage: async () => answers.shift() }, path)
  expect(text()).toContain("Unable to read storage")
  await act(async () => click(button("Try again")))
  expect(text()).toContain("349 MB")
})

it("compares with the oldest reading of the last week and leaves a missing day empty", () => {
  const { days, since } = storageGrowth({ ...sampleStorage, at: "2026-12-23T03:00:00Z", database: 100 }, [
    reading("2026-11-01", 5),
    reading("2026-12-14", 60),
    reading("2026-12-17", 80),
    reading("2026-12-23", 99),
  ])
  expect(since).toEqual({ day: "2026-12-17", bytes: 20 })
  expect(days).toHaveLength(10)
  expect(days.filter((each) => each.database !== null).map((each) => [each.day, each.database])).toEqual([
    ["2026-12-14", 60],
    ["2026-12-17", 80],
    ["2026-12-23", 100],
  ])
})

it("compares with the newest older reading when the last week has none, and with nothing on the first day", () => {
  const now = { ...sampleStorage, at: "2026-12-23T03:00:00Z", database: 50 }
  expect(storageGrowth(now, [reading("2026-12-01", 70), reading("2026-12-05", 60)]).since).toEqual({
    day: "2026-12-05",
    bytes: -10,
  })
  expect(storageGrowth(now, [reading("2026-12-23", 49)]).since).toBeNull()
})

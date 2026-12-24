import { act } from "react"
import { expect, it } from "vitest"
import type { HealthServices } from "./admin-health"
import { sampleHealthServices, sampleHealthServicesOff, sampleHealthServicesTrouble } from "./admin-health-sample"
import { sampleOverview, sampleServices } from "./admin-sample"
import { button, click, loader, show, text, window } from "./testing/admin-dom"

const shownHealth = (services?: HealthServices) =>
  loader(sampleOverview, undefined, undefined, sampleServices, services)

it("says AirDesign is working, what runs and since when", async () => {
  const { load, asked } = shownHealth({ ...sampleHealthServices })
  await show(load, "/admin/health")
  expect(window.document.querySelector("[role=status]")?.textContent).toBe("AirDesign is working")
  expect(text()).toContain("3e75676")
  expect(text()).toContain("Intercom isn't connected")
  expect(asked.filter((each) => each.startsWith("health"))).toHaveLength(6)
})

it("counts what needs a look and says why each service failed", async () => {
  await show(shownHealth(sampleHealthServicesTrouble).load, "/admin/health")
  expect(window.document.querySelector("[role=status]")?.textContent).toBe("3 things need a look")
  expect(text()).toContain("the deploy of 9c1f0a2 failed after it")
  expect(text()).toContain("PostHog refused the key in POSTHOG_READ_KEY. It last worked on")
  expect(text()).toContain("Intercom is limiting how often AirDesign asks.")
  expect(text()).toContain("Linear sent an answer AirDesign can't read. Check its settings. It hasn't worked since")
  const marked = [...window.document.querySelectorAll("[data-service=sentry] li")].map((row) =>
    row.textContent?.includes("new since this deploy"),
  )
  expect(marked).toEqual([true, true, false, false])
})

it("does not call AirDesign working when no service is connected", async () => {
  await show(shownHealth(sampleHealthServicesOff).load, "/admin/health")
  expect(window.document.querySelector("[role=status]")?.textContent).toBe(
    "Nothing wrong found, but some checks couldn't run",
  )
})

it("asks one service again from its row", async () => {
  const { load, asked } = shownHealth(sampleHealthServicesTrouble)
  await show(load, "/admin/health")
  asked.length = 0
  await act(async () => click(window.document.querySelector("[data-health-service=linear] button")))
  expect(asked).toEqual(["health linear"])
})

const live = <Name extends "sentry" | "posthog" | "github">(name: Name, change: object): HealthServices => {
  const { source } = sampleHealthServices[name]
  if (source.state !== "live") throw new Error(`${name} is not live`)
  const changed = { source: { ...source, data: { ...source.data, ...change } }, again: () => undefined }
  return { ...sampleHealthServices, [name]: changed }
}
const unmeasured = Array.from({ length: 14 }, (_, at) => ({
  day: `2026-12-${String(at + 11)}`,
  longest: null,
  held: 0,
}))

it.each([
  ["PostHog heard nothing from the server", live("posthog", { days: unmeasured, pauses: [] })],
  ["GitHub has no deploy of this version", live("github", { live: null })],
  ["the new errors count only from the server's start", live("sentry", { from: "start" })],
])("does not call AirDesign working when %s", async (_, services) => {
  await show(shownHealth(services).load, "/admin/health")
  expect(window.document.querySelector("[role=status]")?.textContent).toBe(
    "Nothing wrong found, but some checks couldn't run",
  )
})

it("says when AirDesign's own database can't be read, and asks it again", async () => {
  let failing = true
  const { load } = shownHealth()
  const overview = async (hideTeam: boolean) => (failing ? undefined : load.overview(hideTeam, 7))
  await show({ ...load, overview }, "/admin/health")
  expect(text()).toContain("Couldn't read AirDesign's database")
  expect(text()).not.toContain("AirDesign is working")
  expect(window.document.querySelector("[data-source-state]")?.textContent).toBe("Databasecouldn't check")
  failing = false
  await act(async () => click(button("Try again")))
  expect(text()).toContain("AirDesign is working")
})

it.each([
  ["slow", "Sentry took too long to answer."],
  ["down", "Sentry isn't answering."],
] as const)("says so when a service is %s, and keeps the keyboard's place on Try again", async (reason, words) => {
  const sentry = { source: { state: "unreachable", reason, worked: null } as const, again: () => undefined }
  await show(shownHealth({ ...sampleHealthServices, sentry }).load, "/admin/health")
  expect(text()).toContain(words)
  const again = window.document.querySelector("[data-health-service=sentry] button")
  expect(again?.getAttribute("aria-label")).toBe("Try again: Sentry")
  await act(async () => click(again))
  expect(window.document.activeElement?.getAttribute("data-health-service")).toBe("sentry")
})

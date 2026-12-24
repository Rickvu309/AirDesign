import type { AdminOverview, AdminPeriod } from "@airdesign/catalog"
import { act } from "react"
import { expect, it, vi } from "vitest"
import { sampleOverview, samplePeople } from "./admin-sample"
import { button, click, held, leave, loader, show, text, window } from "./testing/admin-dom"

const showOverview = (overview: AdminOverview, navigate?: (path: string) => void) =>
  show(loader(overview).load, "/admin", navigate)

const figure = (name: string) => window.document.querySelector(`[data-figure="${name}"]`)?.textContent
const barButtons = () => [...window.document.querySelectorAll<HTMLButtonElement>("li > button[aria-pressed]")]

async function atAddress(address: string, run: () => Promise<void>) {
  window.history.replaceState(null, "", address)
  try {
    await run()
  } finally {
    await leave()
    window.history.replaceState(null, "", "/admin")
  }
}

it("says how each number moved, plainly under ten people and in percent from ten", async () => {
  const { figures } = sampleOverview
  await showOverview({
    ...sampleOverview,
    figures: {
      ...figures,
      signedUp: { ...figures.signedUp, value: 9, before: 3, people: 3 },
      active: { ...figures.active, value: 15, before: 12, people: 12 },
      madeDecks: { ...figures.madeDecks, value: 30, before: 40, people: 9 },
      connected: { ...figures.connected, value: 12, before: 12, people: 12 },
      airaCost: { ...figures.airaCost, value: 1_500_000_000, before: 2_000_000_000, people: 10 },
    },
  })
  expect(figure("signedUp")).toContain("9+6 from 3")
  expect(figure("active")).toContain("15+25% from 12")
  expect(figure("madeDecks")).toContain("30−10 from 40")
  expect(figure("connected")).toContain("12No change from 12")
  expect(figure("airaCost")).toContain("$1.50−25% from $2.00")
})

it("says there is no earlier data in place of a change", async () => {
  await showOverview(sampleOverview)
  expect(figure("connected")).toBe("Connected an agent1No earlier data5 connected now")
})

it("lists the people of the chosen bar, moves with the arrow keys and opens a person", async () => {
  const navigate = vi.fn()
  await showOverview(sampleOverview, navigate)
  expect(text()).toContain("Choose a bar to see who.")
  const list = () => window.document.querySelector("[aria-live=polite]")
  await act(async () => click(barButtons()[5]))
  expect(barButtons()[5]?.getAttribute("aria-pressed")).toBe("true")
  expect(list()?.textContent).toContain("22 Dec: 3 people")
  expect([...(list()?.querySelectorAll("a") ?? [])].map((each) => each.title)).toEqual([
    "ana@example.com",
    "mia@example.com",
    "leo@example.com",
  ])
  await act(async () => click(list()?.querySelector("a")))
  expect(navigate).toHaveBeenCalledWith("/admin/people/ana%40example.com")
  await act(async () =>
    barButtons()[5]?.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })),
  )
  expect(list()?.textContent).toContain("23 Dec: 1 person so far")
  expect(window.document.activeElement).toBe(barButtons()[6])
  await act(async () => click(barButtons()[6]))
  expect(text()).toContain("Choose a bar to see who.")
})

it("asks for the period in the address, keeps a new one there and through a visit to another page", () =>
  atAddress("/admin?days=90", async () => {
    const { asked, load } = loader(sampleOverview, samplePeople)
    await show(load)
    expect(asked).toContain("overview true 90")
    expect(button("90 days")?.getAttribute("aria-pressed")).toBe("true")
    await act(async () => click(button("30 days")))
    expect(asked).toContain("overview true 30")
    expect(asked).toContain("posthog true 30")
    expect(asked).toContain("visits true 30")
    expect(asked.filter((line) => line.startsWith("sentry"))).toHaveLength(1)
    expect(window.location.search).toBe("?days=30")
    window.history.pushState(null, "", "/admin/people")
    await show(load, "/admin/people")
    expect(window.location.search).toBe("")
    window.history.pushState(null, "", "/admin")
    await show(load, "/admin")
    expect(window.location.search).toBe("?days=30")
    await act(async () => click(button("7 days")))
    expect(window.location.search).toBe("")
  }))

it("falls back to seven days for a period it does not offer", () =>
  atAddress("/admin?days=14", async () => {
    const { asked, load } = loader(sampleOverview)
    await show(load)
    expect(asked).toContain("overview true 7")
    expect(window.location.search).toBe("")
  }))

it("gives a plain difference when the period before had nothing", async () => {
  const { figures } = sampleOverview
  await showOverview({
    ...sampleOverview,
    figures: {
      ...figures,
      signedUp: { ...figures.signedUp, value: 12, before: 0, people: 12 },
      airaCost: { ...figures.airaCost, value: 1_000_000, before: 0, people: 12 },
    },
  })
  expect(figure("signedUp")).toContain("12+12 from 0")
  expect(figure("airaCost")).toContain("$0.00No change from $0.00")
})

it("steps to the bar beside the chosen one", async () => {
  await showOverview(sampleOverview)
  const step = (name: string) => window.document.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)
  expect(step("Show the bar before")).toBeNull()
  await act(async () => click(barButtons()[5]))
  await act(async () => click(step("Show the bar after")))
  expect(barButtons()[6]?.getAttribute("aria-pressed")).toBe("true")
  expect(step("Show the bar after")?.disabled).toBe(true)
  await act(async () => click(step("Show the bar before")))
  expect(barButtons()[5]?.getAttribute("aria-pressed")).toBe("true")
})

it("leaves the address alone for someone who is not an admin", () =>
  atAddress("/admin?days=14&x=1#h", async () => {
    await show(loader(undefined).load)
    expect(window.location.href).toContain("/admin?days=14&x=1#h")
  }))

it("keeps the period control when one period fails to load", () =>
  atAddress("/admin", async () => {
    const { load } = loader(sampleOverview)
    const overview = (hideTeam: boolean, days: AdminPeriod) =>
      days === 90 ? Promise.resolve(undefined) : load.overview(hideTeam, days)
    await show({ ...load, overview })
    await act(async () => click(button("90 days")))
    expect(button("Try again")).toBeDefined()
    await act(async () => click(button("7 days")))
    expect(figure("signedUp")).toContain("Signed up")
  }))

it("marks the numbers as old while the team switch loads", async () => {
  const { load } = loader(sampleOverview)
  const { promise } = held<AdminOverview>()
  await show({ ...load, overview: (hideTeam, days) => (hideTeam ? load.overview(hideTeam, days) : promise) })
  await act(async () => click(window.document.querySelector("[role=switch]")))
  expect(figure("airaCost")).toContain("with the team")
  expect(window.document.querySelector("[data-figure]")?.closest("[aria-busy=true]")).not.toBeNull()
})

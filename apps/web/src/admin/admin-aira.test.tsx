import type { AdminAira } from "@airdesign/catalog"
import { act } from "react"
import { expect, it, vi } from "vitest"
import { sampleAira, sampleAiraEmpty } from "./admin-aira-sample"
import { sampleOverview } from "./admin-sample"
import { click, button, leave, loader, show, text, window } from "./testing/admin-dom"

async function showAira(
  aira: AdminAira | undefined,
  address = "/admin/aira",
  navigate: (path: string) => void = () => undefined,
) {
  window.history.replaceState(null, "", address)
  const { asked, load } = loader(sampleOverview, undefined, undefined, undefined, undefined, aira)
  await show(load, "/admin/aira", navigate)
  return asked
}

const airaAsks = (asked: readonly string[]) => asked.filter((line) => line.startsWith("aira "))
const day = (date: string) => window.document.querySelector<HTMLElement>(`[data-day="${date}"] button`)!
const address = () => `${window.location.pathname}${window.location.search}`

it("shows Aira's cost, failures, speed and the people who cost most, with the team's cost beside", async () => {
  const navigate = vi.fn()
  await showAira(sampleAira, "/admin/aira?days=30", navigate)
  expect(window.document.querySelector("h1")?.textContent).toBe("Aira")
  for (const words of [
    "Cost, last 30 days$20.83plus $23.21 by the team",
    "December so far$18.28about $25.58 by month’s end",
    "Failed turns2.2%5 of 226 turns, 3 stopped early, 1 still running",
    "Typical turn3.9\u00a0s1 in 20 takes over 28\u00a0s",
    "Cost per person$3.476 people used Aira, 1 used up a week’s $4.00",
    "Not recorded",
  ])
    expect(text()).toContain(words)
  await act(async () => click(window.document.querySelector("tbody a")))
  expect(navigate).toHaveBeenCalledWith("/admin/people/ana%40example.com")
})

it("tells what a day cost to a pointer, a screen reader and the arrow keys", async () => {
  await showAira(sampleAira)
  expect(day("2026-12-12").getAttribute("aria-label")).toBe("12 Dec: $1.54, Sonnet 5.5 $0.58, Opus 5.5 $0.96")
  expect(window.document.querySelectorAll('[data-day] button[tabindex="0"]')).toHaveLength(1)
  await act(async () => day("2026-12-13").focus())
  await act(async () =>
    day("2026-12-13").dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })),
  )
  expect(window.document.activeElement).toBe(day("2026-12-12"))
  expect(text()).toContain("12 Dec, $1.54")
  await act(async () => {
    day("2026-12-13").dispatchEvent(new window.MouseEvent("pointerover", { bubbles: true }))
  })
  expect(text()).not.toContain("12 Dec, $1.54")
  await act(async () => {
    day("2026-12-13").closest("ul")!.dispatchEvent(new window.MouseEvent("pointerleave"))
  })
  expect(text()).toContain("12 Dec, $1.54")
  await act(async () => day("2026-12-12").blur())
  expect(text()).not.toContain("12 Dec, $1.54")
})

it("asks for the period in the address, keeps a new choice there and ignores one it does not offer", async () => {
  const asked = await showAira(sampleAira, "/admin/aira?days=30")
  expect(airaAsks(asked)).toEqual(["aira true 30"])
  expect(button("30 days")?.getAttribute("aria-pressed")).toBe("true")
  await act(async () => click(button("90 days")))
  expect(airaAsks(asked).at(-1)).toBe("aira true 90")
  expect(address()).toBe("/admin/aira?days=90")
  await leave()
  expect(airaAsks(await showAira(sampleAira, "/admin/aira?days=12"))).toEqual(["aira true 7"])
  expect(address()).toBe("/admin/aira")
})

it("keeps the period in the address when the menu's Aira link is pressed on the Aira page", async () => {
  await showAira(sampleAira, "/admin/aira?days=30", (path) => window.history.pushState(null, "", path))
  await act(async () => click(window.document.querySelector('nav a[href="/admin/aira"]')))
  expect(address()).toBe("/admin/aira?days=30")
})

it("shows a person who is not an admin the not-found page and leaves the address alone", async () => {
  window.history.replaceState(null, "", "/admin/aira?days=12")
  await show(loader(undefined).load, "/admin/aira")
  expect(window.document.querySelector("h1")?.textContent).toBe("Page not found")
  expect(address()).toBe("/admin/aira?days=12")
})

it("says that no one used Aira in a quiet period, and that a page could not load", async () => {
  await showAira(sampleAiraEmpty)
  expect(text()).toContain("No one used Aira in this period.")
  expect(text()).toContain("Too early in the month to estimate")
  expect(text()).not.toContain("NaN")
  await leave()
  await showAira(undefined)
  expect(window.document.querySelector("[role=alert]")?.textContent).toContain("Unable to load this page.")
  expect(button("30 days")).toBeDefined()
})

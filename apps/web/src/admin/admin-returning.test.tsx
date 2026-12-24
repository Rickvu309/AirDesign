import type { AdminOverview } from "@airdesign/catalog"
import { act } from "react"
import { expect, it, vi } from "vitest"
import { sampleOverview, sampleOverviewEmpty, sampleOverviewMonth } from "./admin-sample"
import { click, leave, loader, show, text, window } from "./testing/admin-dom"

const showOverview = (overview: AdminOverview, navigate?: (path: string) => void) =>
  show(loader(overview).load, "/admin", navigate)

const cell = (place: string) => window.document.querySelector<HTMLButtonElement>(`[data-week="${place}"]`)
const dots = (place: string) =>
  [...(cell(place)?.querySelectorAll("[data-dot]") ?? [])].map((each) => each.getAttribute("data-dot"))
const list = () => cell("0-0")?.closest("table")?.parentElement?.parentElement

it("shows a dot for each person under ten and a percentage from ten", async () => {
  await showOverview(sampleOverview)
  expect(cell("1-1")?.textContent).toBe("1")
  expect(dots("1-1")).toEqual(["back", "away"])
  await leave()
  await showOverview(sampleOverviewMonth)
  expect(cell("2-0")?.textContent).toBe("8")
  expect(cell("1-0")?.textContent).toBe("1286%")
  expect(dots("1-0")).toEqual([])
})

it("says which weeks are still running and who is left out", async () => {
  await showOverview(sampleOverview)
  expect(cell("1-0")?.getAttribute("aria-label")).toBe(
    "Signed up in the week of 14 Dec: 2 of 2 edited a deck, 14 Dec to 20 Dec",
  )
  expect(cell("1-1")?.getAttribute("aria-label")).toBe(
    "Signed up in the week of 14 Dec: 1 of 2 edited a deck, 21 Dec to 27 Dec so far",
  )
  expect(text()).toContain("7 people signed up before dates were kept and are left out.")
})

it("lists who came back in the chosen week and who did not, and opens a person", async () => {
  const navigate = vi.fn()
  await showOverview(sampleOverview, navigate)
  await act(async () => click(cell("1-1")))
  expect(list()?.querySelector("[aria-live=polite]")?.textContent).toBe("1 of 2 edited a deck, 21 Dec to 27 Dec so far")
  expect(list()?.textContent).toContain("BBen ItoNot yetKKai Lind")
  await act(async () => click(list()?.querySelector("a")))
  expect(navigate).toHaveBeenCalledWith("/admin/people/ben%40example.com")
  await act(async () => click(cell("1-1")))
  expect(list()?.textContent).not.toContain("Not yet")
})

it("counts the people of a big week it does not name", async () => {
  const who = Array.from({ length: 50 }, (_, at) => ({
    email: `p${String(at)}@example.com`,
    name: `P${String(at)}`,
    weeks: at < 45 ? [0] : [],
  }))
  await showOverview({
    ...sampleOverview,
    returning: { ...sampleOverview.returning, weeks: [{ from: "2026-12-21", people: 70, back: [45], who }] },
  })
  await act(async () => click(cell("0-0")))
  expect(list()?.textContent).toContain("45 of 70 edited a deck")
  expect(list()?.querySelectorAll("a")).toHaveLength(50)
  expect(list()?.textContent).toContain("and 20 more")
})

it("moves through the weeks with the arrow keys, staying on weeks that exist", async () => {
  await showOverview(sampleOverview)
  const press = (key: string) =>
    act(async () =>
      window.document.activeElement?.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true })),
    )
  cell("0-0")?.focus()
  await press("ArrowRight")
  expect(window.document.activeElement).toBe(cell("0-0"))
  await press("ArrowDown")
  await press("ArrowRight")
  expect(window.document.activeElement).toBe(cell("1-1"))
  expect(cell("1-1")?.getAttribute("aria-pressed")).toBe("true")
  await press("ArrowUp")
  expect(window.document.activeElement).toBe(cell("0-0"))
})

it("compares people with and without their own agent, in percent only from ten people", async () => {
  await showOverview(sampleOverviewMonth)
  expect(text()).toContain("Same week25 of 2696%26 of 3770%")
  expect(text()).toContain("+3 weeks3 of 81 of 119%")
})

it("says so when nobody signed up lately", async () => {
  await showOverview(sampleOverviewEmpty)
  expect(text()).toContain("No one has signed up this week or in the seven before.")
  expect(text()).toContain("This fills in once the first sign-up week is over.")
})

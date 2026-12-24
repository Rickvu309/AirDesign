import type { AdminChanges } from "@airdesign/catalog"
import { act } from "react"
import { expect, it, vi } from "vitest"
import { sampleChanges } from "./admin-changes-sample"
import { sampleFeedback } from "./admin-feedback-sample"
import { sampleOverview, samplePersonCredited } from "./admin-sample"
import { button, click, loader, show as showPage, window } from "./testing/admin-dom"

const host = window.document.querySelector("div")!

function show(changes: AdminChanges | undefined, navigate: (path: string) => void = () => undefined) {
  return showPage({ ...loader(sampleOverview).load, changes: async () => changes }, "/admin/changes", navigate)
}

const rows = () => [...host.querySelectorAll("[data-change]")].map((row) => row.textContent ?? "")

it("says what each change was, for whom, by whom and whether an agent made it", async () => {
  const navigate = vi.fn()
  await show(sampleChanges, navigate)
  const expected = [
    ["Ana Ruiz", "Added $10.00 in credits", "“Thanks for testing the chart tools”", "By kai@example.com, by hand"],
    ["Mia Chen", "Marked feedback as handled", "“Can I lock a slide", "By an agent of kai@example.com"],
    ["Mia Chen", "Reopened feedback", "“Can I lock a slide", "By lan@example.com, by hand"],
    ["Ben Ito", "Marked feedback as handled", "二行目も同じです。", "By an admin who deleted their account, by hand"],
    ["Ana Ruiz", "Took back $5.00 in credits", "By an agent of kai@example.com"],
    ["a.very.long.address.that.keeps.going", "Added $10.00 in credits", "By kai@example.com"],
  ]
  expect(rows()).toHaveLength(expected.length)
  for (const [at, parts] of expected.entries()) for (const part of parts) expect(rows()[at]).toContain(part)
  expect(rows().at(-1)).not.toContain("by hand")
  expect(host.textContent).toContain("Showing the newest 6 of 7.")
  expect(host.querySelector('nav a[aria-current="page"]')?.textContent).toBe("Changes")
  await act(async () => host.querySelector<HTMLElement>("[data-change] a")?.click())
  expect(navigate).toHaveBeenCalledWith("/admin/people/ana%40example.com")
})

it("reads the log again when a mark or an addition is undone after leaving the page it was made on", async () => {
  const asked: string[] = []
  const answer = { at: "2026-12-23T03:40:00Z", by: "kai@example.com" }
  const load = {
    ...loader(sampleOverview, undefined, samplePersonCredited).load,
    feedback: async () => sampleFeedback,
    handleFeedback: async (ask: { handled: boolean }) => ({ ok: true as const, handled: ask.handled ? answer : null }),
    changes: async () => {
      asked.push("changes")
      return sampleChanges
    },
  }
  const at = (path: string) => showPage(load, path)
  const press = (words: string) => act(async () => click(button(words)))
  await at("/admin/feedback")
  await press("Mark as handled")
  await at("/admin/changes")
  expect(asked).toHaveLength(1)
  await press("Undo")
  expect(asked).toHaveLength(2)
  await at("/admin/people/ana%40example.com")
  await press("Add credits")
  await press("Add $10.00")
  await at("/admin/changes")
  expect(asked).toHaveLength(3)
  await press("Undo")
  expect(asked).toHaveLength(4)
})

it("offers no way to change an entry", async () => {
  await show(sampleChanges)
  expect(host.querySelectorAll("main button, main input, main [role=switch]")).toHaveLength(0)
})

it("says so when nothing has changed yet", async () => {
  await show({ total: 0, items: [] })
  expect(host.textContent).toContain("No changes yet.")
})

it("says so when the page cannot load", async () => {
  await show(undefined)
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("Unable to load this page.")
})

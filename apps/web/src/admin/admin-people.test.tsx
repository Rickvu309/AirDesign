import type { AdminPeople } from "@airdesign/catalog"
import { act } from "react"
import { expect, it, vi } from "vitest"
import { sampleOverview, samplePeople, samplePerson } from "./admin-sample"
import { button, click, loader, show, text, window } from "./testing/admin-dom"

const names = () => [...window.document.querySelectorAll("tbody tr a")].map((link) => link.textContent)
const pressed = () =>
  [...window.document.querySelectorAll('[aria-pressed="true"]')].map((each) => each.textContent?.replace(/\d+$/, ""))

async function showPeople(people: AdminPeople = samplePeople, address = "/admin/people") {
  window.history.replaceState(null, "", address)
  const navigate = vi.fn()
  const { load } = loader(sampleOverview, people, samplePerson)
  const again = () => show(load, "/admin/people", navigate)
  await again()
  return { navigate, again, leave: () => show(load, "/admin", navigate) }
}

async function search(words: string) {
  const field = window.document.querySelector<HTMLInputElement>("input[type=search]")!
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!
  await act(async () => {
    setValue.call(field, words)
    field.dispatchEvent(new window.Event("input", { bubbles: true }))
  })
}

it("lists people newest activity first, searches by name or email and opens a person", async () => {
  const { navigate } = await showPeople()
  expect(names()).toEqual(["Mia Chen", "Ana Ruiz", "Leo Park", "Sam Okafor", "Ben Ito", "noname"])
  await search("SAM@")
  expect(names()).toEqual(["Sam Okafor"])
  expect(text()).toContain("1 of 6 people")
  await search("zed")
  expect(text()).toContain("No one matches “zed”.")
  await act(async () => click(button("Clear filters")))
  expect(names()).toHaveLength(6)
  await search("ana")
  await act(async () => click(window.document.querySelector("tbody tr td:nth-child(4)")))
  expect(navigate).toHaveBeenCalledWith("/admin/people/ana%40example.com")
})

it("answers who never started and who costs the most in one click each", async () => {
  await showPeople()
  await act(async () => click(button("Aira cost")))
  expect(names()).toEqual(["Ana Ruiz", "Sam Okafor", "Mia Chen", "Ben Ito", "Leo Park", "noname"])
  expect(window.document.querySelector('[aria-sort="descending"]')?.textContent).toBe("Aira cost")
  await act(async () => click(button("Never started2")))
  expect(names()).toEqual(["Leo Park", "noname"])
  expect(text()).toContain("2 of 6 people. Signed up over a day ago and has no file.")
  await act(async () => click(button("Uses Aira0")))
  expect(text()).toContain("No one fits these filters.")
  expect(button("Copy 0 emails")?.disabled).toBe(true)
})

it("keeps the search, filters and order in the address and reads them back", async () => {
  const { leave } = await showPeople()
  await act(async () => click(button("Active2")))
  await act(async () => click(button("Has an agent2")))
  await act(async () => click(button("Aira cost")))
  await act(async () => click(button("Aira cost")))
  await search("a")
  const address = `${window.location.pathname}${window.location.search}`
  expect(address).toBe("/admin/people?stage=active&agent=yes&sort=aira-cost&order=up&q=a")
  await leave()
  const { again } = await showPeople(samplePeople, address)
  expect(names()).toEqual(["Sam Okafor", "Ana Ruiz"])
  expect(pressed()).toEqual(["Active", "Has an agent"])
  expect(window.document.querySelector<HTMLInputElement>("input[type=search]")?.value).toBe("a")
  window.history.pushState(null, "", "/admin/people")
  await again()
  expect(names()).toHaveLength(6)
  expect(pressed()).toEqual(["All"])
})

it("copies the emails of the people shown, in their order", async () => {
  const writeText = vi.fn(async () => undefined)
  Object.defineProperty(window.navigator, "clipboard", { value: { writeText }, configurable: true })
  await showPeople(samplePeople, "/admin/people?agent=yes&sort=name")
  await act(async () => click(button("Copy 3 emails")))
  expect(writeText).toHaveBeenCalledWith("ana@example.com, ben@example.com, sam@example.com")
  expect(button("Copied")).toBeDefined()
})

it("draws only the rows near the screen for 5,000 people and says how many there are", async () => {
  const people = Array.from({ length: 5_000 }, (_, at) => ({
    ...samplePeople.people[1]!,
    email: `p${at}@example.com`,
  }))
  await showPeople({ people, hidden: 0 })
  expect(window.document.querySelector("table")?.getAttribute("aria-rowcount")).toBe("5001")
  expect(names().length).toBeGreaterThan(10)
  expect(names().length).toBeLessThan(100)
})

import type { AdminOverview } from "@airdesign/catalog"
import { act } from "react"
import { expect, it, vi } from "vitest"
import {
  sampleOverview,
  samplePeople,
  samplePerson,
  sampleServicesOff,
  sampleServicesUnreachable,
} from "./admin-sample"
import { sampleWaitlist } from "./admin-waitlist-sample"
import { button, click, held, loader, show, text, window } from "./testing/admin-dom"

it("shows nothing until the server answers, then the overview", async () => {
  const { promise, answer } = held<AdminOverview>()
  await show({ ...loader(sampleOverview).load, overview: () => promise })
  expect(text()).toBe("")
  await act(async () => answer(sampleOverview))
  expect(window.document.querySelector("h1")?.textContent).toBe("Overview")
  expect(text()).toContain("People who edited a deck, per day")
})

async function showOverview(overview: AdminOverview, navigate: (path: string) => void = () => undefined) {
  const { load } = loader(overview)
  await show(load, "/admin", navigate)
}

const needRows = () => [...window.document.querySelectorAll('a[href^="/admin/people/"]')]

it("says why each person needs a hand and opens them", async () => {
  const navigate = vi.fn()
  await showOverview(sampleOverview, navigate)
  for (const line of [
    "“The bar chart keeps its old colors",
    "Aira couldn’t answer 3 times in the last week",
    "Used $3.98 of $4.00 for Aira this week, with $0.00 in credits",
    "has no deck",
    "Was active on 6 days, then stopped on",
  ])
    expect(text()).toContain(line)
  await act(async () => click(needRows()[1]))
  expect(navigate).toHaveBeenCalledWith("/admin/people/mia%40example.com")
})

it("shows five people first and the rest when asked", async () => {
  const [first] = sampleOverview.needsYou.people
  const people = Array.from({ length: 7 }, (_, at) => ({ ...first!, email: `p${at}@example.com` }))
  await showOverview({ ...sampleOverview, needsYou: { total: 7, people } })
  expect(needRows()).toHaveLength(5)
  await act(async () => click(button("Show all 7")))
  expect(needRows()).toHaveLength(7)
  expect(button("Show all 7")).toBeUndefined()
  expect(window.document.activeElement).toBe(needRows()[5])
  const toggle = window.document.querySelector<HTMLElement>("[role=switch]")!
  toggle.focus()
  await showOverview({ ...sampleOverview, needsYou: { total: 6, people: people.slice(1) } })
  await act(async () => click(toggle))
  expect(needRows()).toHaveLength(6)
  expect(window.document.activeElement).toBe(toggle)
})

it("says how many it shows when more people need you than the server sends", async () => {
  const [first] = sampleOverview.needsYou.people
  const people = Array.from({ length: 20 }, (_, at) => ({ ...first!, email: `p${at}@example.com` }))
  await showOverview({ ...sampleOverview, needsYou: { total: 23, people } })
  expect(button("Show the first 20")).toBeDefined()
})

it("says nobody needs you when the list is empty", async () => {
  await showOverview({ ...sampleOverview, needsYou: { total: 0, people: [] } })
  expect(text()).toContain("Nobody needs you right now.")
  expect(needRows()).toHaveLength(0)
})

it.each(["/admin", "/admin/people", "/admin/people/ana%40example.com", "/admin/waitlist"])(
  "shows the app's not-found page at %s when the server refuses",
  async (path) => {
    const { load } = loader(undefined)
    await show(load, path)
    expect(window.document.querySelector("h1")?.textContent).toBe("Page not found")
    expect(text()).not.toContain("Overview")
  },
)

it("names the settings of a source that is not connected", async () => {
  const { load } = loader(sampleOverview, undefined, undefined, sampleServicesOff)
  await show(load)
  const codes = [...window.document.querySelectorAll("[data-service]:not([data-service=visits]) code")].map(
    (code) => code.textContent,
  )
  expect(codes).toEqual([
    "SENTRY_READ_TOKEN",
    "SENTRY_ORG",
    "POSTHOG_READ_KEY",
    "POSTHOG_PROJECT_ID",
    "GITHUB_REPO",
    "INTERCOM_ACCESS_TOKEN",
  ])
  expect(text()).toContain("Intercom isn't connected.")
  const states = [...window.document.querySelectorAll("[data-source-state]")].map((row) => row.textContent)
  expect(states).toEqual([
    "Databaselive",
    "Sentrynot connected",
    "PostHognot connected",
    "GitHubnot connected",
    "Intercomnot connected",
  ])
})

it("keeps the page when a source cannot be reached", async () => {
  await show(loader(sampleOverview, undefined, undefined, sampleServicesUnreachable).load)
  expect(text()).toContain("Sentry refused the key in SENTRY_READ_TOKEN.")
  expect(text()).toContain("Can I export to PowerPoint?")
  expect(text()).toContain("From sign-up to their own agent")
})

it("keeps the team switch while moving between pages and sends it with each request", async () => {
  const { asked, load } = loader(sampleOverview, samplePeople, samplePerson)
  const navigate = vi.fn()
  await show(load, "/admin", navigate)
  expect(text()).toContain("Hide team and test accounts (4)")
  await act(async () => click(window.document.querySelector("[role=switch]")))
  await show(load, "/admin/people", navigate)
  expect(asked.filter((line) => /^(overview|people|github|posthog)/.test(line))).toEqual([
    "overview true 7",
    "posthog true 7",
    "github true 7",
    "overview false 7",
    "posthog false 7",
    "people false",
  ])
  expect(window.document.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false")
})

it("shows a person's counts, credits and agents, never what their decks hold", async () => {
  const { asked, load } = loader(sampleOverview, samplePeople, samplePerson)
  await show(load, "/admin/people/ana%40example.com")
  expect(asked).toContain("person true ana@example.com")
  expect(window.document.querySelector("h1")?.textContent).toBe("Ana Ruiz")
  expect(text()).toContain("ana@example.com, signed up before dates were kept")
  for (const line of ["3 Aira turns, $0.18", "12 deck edits", "Claude Code: 8 runs", "Connected Codex", "Made 2 decks"])
    expect(text()).toContain(line)
  expect(text()).toContain("$2.35 of $4.00")
  expect(text()).toContain("Copy email")
  expect(text()).toContain("No credits added yet.")
  expect(text()).toContain("Waiting for Pro since 12 Dec and credits since 19 Dec")
})

it("adds credits once from the dialog, shows the history and explains a refused take back", async () => {
  const { asked, load } = loader(sampleOverview, samplePeople, samplePerson)
  await show(load, "/admin/people/ana%40example.com")
  await act(async () => click(button("Add credits")))
  const page = () => window.document.body.textContent ?? ""
  expect(page()).toContain("Add credits for Ana Ruiz")
  expect(page()).toContain("ana@example.com, balance $0.00")
  await act(async () => click(button("$25")))
  expect(button("$25")?.getAttribute("aria-pressed")).toBe("true")
  expect(page()).toContain("$25.00")
  const fields = window.document.body.querySelectorAll("input")
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!
  await act(async () => {
    setValue.call(fields[1], "  Thanks for testing  ")
    fields[1]!.dispatchEvent(new window.Event("input", { bubbles: true }))
  })
  await act(async () => {
    click(button("Add $25.00"))
    click(button("Add $25.00"))
  })
  expect(asked.filter((line) => line.startsWith("add "))).toEqual([
    `add ${JSON.stringify({ email: "ana@example.com", cents: 2500, once: "once-1", note: "Thanks for testing" })}`,
  ])
  expect(page()).not.toContain("Add credits for Ana Ruiz")
  expect(text()).toContain("+$10.00")
  expect(text()).toContain("Added by kai@example.com")
  expect(page()).toContain("Added $25.00 to Ana Ruiz’s credits")
  await act(async () => click(button("Undo")))
  expect(asked.at(-1)).toBe(`take ${JSON.stringify({ email: "ana@example.com", entry: "41", once: "once-2" })}`)
  await act(async () => click(button("Take back")))
  expect(asked.at(-1)).toBe(`take ${JSON.stringify({ email: "ana@example.com", entry: "41", once: "once-3" })}`)
  expect(text()).toContain("They already spent these credits, so there’s nothing left to take back.")
})

it("keeps Add off for an amount over $100 and says what fits", async () => {
  const { asked, load } = loader(sampleOverview, samplePeople, samplePerson)
  await show(load, "/admin/people/ana%40example.com")
  await act(async () => click(button("Add credits")))
  const amount = window.document.body.querySelector("input")!
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!
  await act(async () => {
    setValue.call(amount, "250")
    amount.dispatchEvent(new window.Event("input", { bubbles: true }))
  })
  expect(window.document.body.textContent).toContain("Enter an amount from $0.01 to $100.")
  expect(button("Add credits", window.document.querySelector('[role="dialog"]')!)?.disabled).toBe(true)
  expect(asked.some((line) => line.startsWith("add "))).toBe(false)
})

it("says so when no one has the email", async () => {
  const { load } = loader(sampleOverview, samplePeople, undefined)
  await show(load, "/admin/people/nobody%40example.com")
  expect(text()).toContain("No one has this email.")
})

it("lists each waiting address once, links only the ones with an account and copies the shown list", async () => {
  const { asked, load } = loader(sampleOverview)
  const navigate = vi.fn()
  const copied: string[] = []
  Object.defineProperty(window.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (words: string) => void copied.push(words) },
  })
  await show(load, "/admin/waitlist", navigate)
  expect(asked).toContain("waitlist true")
  const rows = () => [...window.document.querySelectorAll("tbody tr")]
  expect(rows()).toHaveLength(6)
  const links = () => [...window.document.querySelectorAll("tbody a")].map((link) => link.textContent)
  expect(links()).toEqual(["Mia Chen", "Leo Park", "Ana Ruiz", "noname", "Sam Okafor"])
  const stranger = rows()[2]!
  expect(stranger.textContent).toContain("kai.longer.address@studio.example.com")
  expect(stranger.textContent).toContain("No account")
  expect(stranger.querySelector("a")).toBeNull()
  await act(async () => click(button("Copy 6 emails")))
  expect(copied.at(-1)?.split(", ")).toEqual(sampleWaitlist.waiting.map((row) => row.email))
  expect(button("Copied")).toBeDefined()
  await act(async () => click(button("Credits3")))
  expect(links()).toEqual(["Ana Ruiz", "Leo Park", "Sam Okafor"])
  await act(async () => click(button("Copy 3 emails")))
  expect(copied.at(-1)).toBe("ana@example.com, leo@example.com, sam@example.com")
  await act(async () => click(window.document.querySelector("tbody a")))
  expect(navigate).toHaveBeenCalledWith("/admin/people/ana%40example.com")
})

it("says when the browser refuses to copy, and when no one is waiting", async () => {
  Object.defineProperty(window.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async () => Promise.reject(new Error("denied")) },
  })
  const load = loader(sampleOverview).load
  await show({ ...load, waitlist: async () => sampleWaitlist }, "/admin/waitlist")
  await act(async () => click(button("Copy 6 emails")))
  expect(button("Unable to copy")).toBeDefined()
  await show({ ...load, waitlist: async () => ({ waiting: [], hidden: 0 }) }, "/admin")
  await show({ ...load, waitlist: async () => ({ waiting: [], hidden: 0 }) }, "/admin/waitlist")
  expect(text()).toContain("No one is waiting yet.")
  expect(text()).not.toContain("Copy")
})

import type { AdminOverview, AdminPersonServices, AdminPersonView } from "@airdesign/catalog"
import { act } from "react"
import { expect, it, vi } from "vitest"
import {
  sampleOverview,
  samplePeople,
  samplePerson,
  samplePersonBusy,
  samplePersonQuiet,
  samplePersonServicesQuiet,
  sampleServicesOff,
  sampleServicesUnreachable,
} from "./admin-sample"
import { sampleChanges } from "./admin-changes-sample"
import { sampleWaitlist } from "./admin-waitlist-sample"
import type { PersonServices } from "./admin-services"
import { button, click, held, loader, show, text, window } from "./testing/admin-dom"

it("shows nothing until the server answers, then the overview", async () => {
  const { promise, answer } = held<AdminOverview>()
  await show({ ...loader(sampleOverview).load, overview: () => promise })
  expect(text()).toBe("")
  await act(async () => answer(sampleOverview))
  expect(window.document.querySelector("h1")?.textContent).toBe("Overview")
  expect(text()).toContain("People who edited a file, per day")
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
    "has no file",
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
  expect(text()).toContain("Intercom isn’t connected.")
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
  expect(text()).toContain("5 files, 42 slides and pages, 45 Aira turns, $2.70 of Aira")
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

function openPerson(person: AdminPersonView, services?: PersonServices) {
  return show(
    loader(sampleOverview, samplePeople, person, undefined, undefined, undefined, services).load,
    "/admin/people/ana%40example.com",
  )
}

const noServices: PersonServices = {
  sentry: samplePersonServicesQuiet.posthog,
  posthog: samplePersonServicesQuiet.posthog,
  intercom: samplePersonServicesQuiet.posthog,
  links: new Map(),
}

const entries = () => [...window.document.querySelectorAll("[data-entry]")]

it("tells a person's story newest first, with a replay beside the events of its own time", async () => {
  await openPerson(samplePerson)
  expect(entries().map((entry) => entry.getAttribute("data-entry"))).toEqual([
    "agent",
    "did",
    "error",
    "edits",
    "replay",
    "feedback",
    "aira",
    "aira",
    "disconnected",
    "connected",
    "files",
    "replay",
    "credits",
    "agent",
    "edits",
    "signed up",
  ])
  expect(entries()[5]?.querySelector("a")?.getAttribute("href")).toBe("https://linear.example.com/issue/AD-12")
  const words = entries().map((entry) => entry.textContent ?? "")
  for (const [at, line] of [
    [0, "Claude Code edited 1 file8 runs, 9 min"],
    [2, "TypeError: Failed to fetchError in web, 3 times"],
    [3, "Edited 2 files12 edits, 5 min"],
    [4, "Watch the replay6 min"],
    [5, "Can it keep them?"],
    [6, "2 Aira turns failed"],
    [8, "Disconnected Cursor"],
    [12, "By kai@example.com, “Thanks for testing the chart tools”"],
  ] as const)
    expect(words[at]).toContain(line)
  expect(entries()[4]?.querySelector("a")?.getAttribute("href")).toBe("https://posthog.example.com/replay/1")
  expect(text()).toContain("Nothing for 15 days")
})

it("says an admin deleted their account when their name is gone from a gift or from handled feedback", async () => {
  const at = "2026-12-22T07:12:00Z"
  const told: AdminPersonView["timeline"]["entries"] = [
    { kind: "credits", at, change: "added", cents: 500, by: "" },
    { kind: "feedback", at, text: "Thanks", sender: "person", link: null, handled: { at, by: "" } },
  ]
  await openPerson({ ...samplePerson, timeline: { ...samplePerson.timeline, entries: told } }, noServices)
  expect(entries()[0]?.textContent).toContain("By an admin who deleted their account")
  expect(entries()[1]?.textContent).toContain("Handled by an admin who deleted their account, 22 Dec")
})

it("marks the days a person was seen, the days only their agent was, and the days with trouble", async () => {
  await openPerson(samplePerson)
  const days = [...window.document.querySelectorAll("[data-presence]")]
  expect(days).toHaveLength(90)
  expect(days.filter((day) => day.getAttribute("data-presence") === "here")).toHaveLength(3)
  expect(days.filter((day) => day.getAttribute("data-presence") === "agent")).toHaveLength(1)
  expect(days.filter((day) => day.getAttribute("title")?.includes("An error or a failed Aira turn"))).toHaveLength(1)
  expect(window.document.querySelector("[role=img]")?.getAttribute("aria-label")).toBe("Seen on 3 of the last 90 days")
})

it("marks every day a stretch of work reached, and sets apart a file others edit too", async () => {
  const night = {
    kind: "edits",
    at: new Date(2026, 11, 20, 23, 50).toISOString(),
    until: new Date(2026, 11, 21, 1).toISOString(),
    count: 9,
    files: 1,
  } as const
  const shared = {
    ...night,
    at: new Date(2026, 11, 10, 9).toISOString(),
    until: new Date(2026, 11, 10, 9).toISOString(),
  }
  await openPerson(
    {
      ...samplePerson,
      timeline: { ...samplePerson.timeline, entries: [night, { ...shared, shared: true }] },
    },
    noServices,
  )
  const marked = (state: string) =>
    [...window.document.querySelectorAll(`[data-presence="${state}"]`)].map((day) => day.getAttribute("title"))
  expect(marked("here")).toEqual(["Sun 20 Dec: Seen", "Mon 21 Dec: Seen"])
  expect(marked("shared")).toEqual(["Thu 10 Dec: Only a shared file changed"])
  expect(text()).toContain("1 shared file edited9 edits, 1 min, by them or someone they share with")
})

it("never calls the time before the timeline quiet", async () => {
  const since = new Date(2026, 8, 25).toISOString()
  const edited = { kind: "edits", at: since, until: since, count: 1, files: 1 } as const
  const signedUp = { kind: "signed up", at: new Date(2026, 1, 1).toISOString() } as const
  await openPerson(
    {
      ...samplePerson,
      timeline: { ...samplePerson.timeline, since, entries: [edited, signedUp] },
    },
    noServices,
  )
  expect(text()).toContain("Events before Fri 25 Sept aren’t shown")
  expect(text()).not.toMatch(/Nothing for/)
})

it("says once which services are left out, and holds a person with no history", async () => {
  await openPerson(samplePersonQuiet, samplePersonServicesQuiet)
  expect(text().match(/Left out:/g)).toHaveLength(1)
  expect(text()).toContain(
    "Left out: replays, exports and allowance limits (PostHog isn’t connected); errors (Sentry: not answering); support conversations (Intercom: rate limited).",
  )
  expect(text()).toContain("Nothing has happened here yet.")
})

it("shows the database's story at once, then every service's events together when the last one answers", async () => {
  const { load } = loader(sampleOverview, samplePeople, samplePerson)
  const sentry = held<AdminPersonServices["sentry"]>()
  let asked = 0
  const slow: typeof load = {
    ...load,
    personService: async (service, hideTeam, email) => {
      if (service !== "sentry") return load.personService(service, hideTeam, email)
      asked += 1
      return (await sentry.promise) as never
    },
  }
  await show(slow, "/admin/people/ana%40example.com")
  expect(entries()).toHaveLength(12)
  expect(text()).toContain("Loading errors…")
  await act(async () => sentry.answer(undefined))
  expect(entries()).toHaveLength(15)
  expect(text()).toContain("errors (Sentry: couldn’t check)")
  await act(async () => click(button("Try again")))
  expect(asked).toBe(2)
})

it("holds 90 busy days and shows the earlier ones when asked", async () => {
  await openPerson(samplePersonBusy, noServices)
  expect(entries()).toHaveLength(100)
  await act(async () => click(button("Show earlier")))
  expect(entries()).toHaveLength(300)
  await act(async () => click(button("Show earlier")))
  expect(entries()).toHaveLength(450)
  expect(button("Show earlier")).toBeUndefined()
})

it("steps through the list a person was opened from, in its order and with its search", async () => {
  const { load } = loader(sampleOverview, samplePeople, samplePerson)
  const navigate = vi.fn()
  const at = (path: string) => show({ ...load, changes: async () => sampleChanges }, path, navigate)
  const step = (label: string) => window.document.querySelector(`a[aria-label="${label}"]`)
  await openPerson(samplePerson)
  expect(step("Next person")).toBeNull()
  await at("/admin/people")
  await act(async () => click(window.document.querySelector("tbody tr:nth-child(2) a")))
  expect(navigate).toHaveBeenLastCalledWith("/admin/people/ana%40example.com")
  await at("/admin/people/ana%40example.com")
  expect(text()).toContain("2 of 6")
  await act(async () => click(step("Next person")))
  expect(navigate).toHaveBeenLastCalledWith("/admin/people/leo%40example.com")
  await act(async () => click(step("Previous person")))
  expect(navigate).toHaveBeenLastCalledWith("/admin/people/mia%40example.com")
  await at("/admin/waitlist")
  await act(async () => click(window.document.querySelector('tbody a[href="/admin/people/ana%40example.com"]')))
  await at("/admin/people/ana%40example.com")
  const withAccount = sampleWaitlist.waiting.filter((row) => row.account !== null)
  expect(text()).toContain(`of ${String(withAccount.length)}`)
  await at("/admin/changes")
  await act(async () => click(window.document.querySelector('[data-change] a[href="/admin/people/ana%40example.com"]')))
  await at("/admin/people/ana%40example.com")
  expect(step("Next person")).toBeNull()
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

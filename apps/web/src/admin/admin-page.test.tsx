import type { AdminCredits, AdminOverview, AdminPeople, AdminPersonView } from "@airdesign/catalog"
import { act } from "react"
import { afterAll, afterEach, expect, it, vi } from "vitest"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body><div></div></body></html>", {
  url: "https://studio.example.com/admin",
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  navigator: window.navigator,
  HTMLElement: window.HTMLElement,
  HTMLInputElement: window.HTMLInputElement,
  Element: window.Element,
  Node: window.Node,
  MouseEvent: window.MouseEvent,
  IS_REACT_ACT_ENVIRONMENT: true,
  requestAnimationFrame: (run: FrameRequestCallback) => setTimeout(() => run(0), 0),
  cancelAnimationFrame: (id: number) => clearTimeout(id),
}))
  vi.stubGlobal(name, value)
vi.stubGlobal(
  "fetch",
  vi.fn(async () =>
    Response.json({ ok: true, account: { email: "ana@example.com", name: "Ana", format: "standard" } }),
  ),
)

const { createRoot } = await import("react-dom/client")
const { AdminPage } = await import("./admin-page")
const { NotFoundPage } = await import("@/decks/not-found-page")
const {
  sampleCreditHistory,
  sampleOverview,
  sampleOverviewOff,
  sampleOverviewUnreachable,
  samplePeople,
  samplePerson,
} = await import("./admin-sample")

const host = window.document.querySelector("div")!
let root = createRoot(host)

afterEach(async () => {
  await act(async () => root.unmount())
  root = createRoot(host)
})

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

function loader(overview: AdminOverview | undefined, people?: AdminPeople, person?: AdminPersonView) {
  const asked: string[] = []
  let onces = 0
  const added: AdminCredits = { credits: 1000, creditHistory: sampleCreditHistory.slice(0, 1) }
  return {
    asked,
    load: {
      once: () => `once-${++onces}`,
      addCredits: async (ask: object) => {
        asked.push(`add ${JSON.stringify(ask)}`)
        return { kind: "done" as const, ...added }
      },
      takeBack: async (ask: object) => {
        asked.push(`take ${JSON.stringify(ask)}`)
        return { kind: "refused" as const, refusal: "spent" as const }
      },
      overview: async (hideTeam: boolean) => {
        asked.push(`overview ${String(hideTeam)}`)
        return overview
      },
      people: async (hideTeam: boolean) => {
        asked.push(`people ${String(hideTeam)}`)
        return people
      },
      person: async (hideTeam: boolean, email: string) => {
        asked.push(`person ${String(hideTeam)} ${email}`)
        return person
      },
    },
  }
}

function text() {
  return host.textContent ?? ""
}

function click(element: Element | null | undefined) {
  if (!element) throw new Error("Nothing to click")
  element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }))
}

it("shows nothing until the server answers, then the overview", async () => {
  let answer: (overview: AdminOverview) => void = () => undefined
  const load = {
    ...loader(undefined).load,
    overview: () => new Promise<AdminOverview>((resolve) => (answer = resolve)),
  }
  await act(async () =>
    root.render(
      <AdminPage notFound={<NotFoundPage kind="address" />} path="/admin" navigate={() => undefined} load={load} />,
    ),
  )
  expect(text()).toBe("")
  await act(async () => answer(sampleOverview))
  expect(window.document.querySelector("h1")?.textContent).toBe("Overview")
  expect(text()).toContain("People who edited a deck, per week")
  expect(text()).toContain("2 so far")
})

async function showOverview(overview: AdminOverview, navigate: (path: string) => void = () => undefined) {
  const { load } = loader(overview)
  await act(async () =>
    root.render(<AdminPage notFound={<NotFoundPage kind="address" />} path="/admin" navigate={navigate} load={load} />),
  )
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
  await showOverview({ ...sampleOverviewOff, needsYou: { total: 0, people: [] } })
  expect(text()).toContain("Nobody needs you right now.")
  expect(needRows()).toHaveLength(0)
})

it.each(["/admin", "/admin/people", "/admin/people/ana%40example.com"])(
  "shows the app's not-found page at %s when the server refuses",
  async (path) => {
    const { load } = loader(undefined, samplePeople, samplePerson)
    await act(async () =>
      root.render(
        <AdminPage notFound={<NotFoundPage kind="address" />} path={path} navigate={() => undefined} load={load} />,
      ),
    )
    expect(window.document.querySelector("h1")?.textContent).toBe("Page not found")
    expect(text()).not.toContain("Overview")
  },
)

it("names the settings of a source that is not connected and keeps the page when one cannot be reached", async () => {
  const { load } = loader(sampleOverviewOff)
  await act(async () =>
    root.render(
      <AdminPage notFound={<NotFoundPage kind="address" />} path="/admin" navigate={() => undefined} load={load} />,
    ),
  )
  const codes = [...window.document.querySelectorAll("code")].map((code) => code.textContent)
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
  await act(async () => root.unmount())
  root = createRoot(host)
  await act(async () =>
    root.render(
      <AdminPage
        notFound={<NotFoundPage kind="address" />}
        path="/admin"
        navigate={() => undefined}
        load={loader(sampleOverviewUnreachable).load}
      />,
    ),
  )
  expect(text()).toContain("Couldn't reach Sentry.")
  expect(text()).toContain("Can I export to PowerPoint?")
  expect(text()).toContain("From sign-up to their own agent")
})

it("keeps the team switch while moving between pages and sends it with each request", async () => {
  const { asked, load } = loader(sampleOverview, samplePeople, samplePerson)
  const navigate = vi.fn()
  await act(async () =>
    root.render(<AdminPage notFound={<NotFoundPage kind="address" />} path="/admin" navigate={navigate} load={load} />),
  )
  expect(text()).toContain("Hide team and test accounts (4)")
  await act(async () => click(window.document.querySelector("[role=switch]")))
  await act(async () =>
    root.render(
      <AdminPage notFound={<NotFoundPage kind="address" />} path="/admin/people" navigate={navigate} load={load} />,
    ),
  )
  expect(asked).toEqual(["overview true", "overview false", "people false"])
  expect(window.document.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false")
})

it("lists people newest activity first, filters by name or email and opens a person", async () => {
  const { load } = loader(sampleOverview, samplePeople, samplePerson)
  const navigate = vi.fn()
  await act(async () =>
    root.render(
      <AdminPage notFound={<NotFoundPage kind="address" />} path="/admin/people" navigate={navigate} load={load} />,
    ),
  )
  const names = () => [...window.document.querySelectorAll("tbody tr a")].map((link) => link.textContent)
  expect(names()).toEqual(["Mia Chen", "Ana Ruiz", "Leo Park", "Sam Okafor", "Ben Ito", "noname"])
  const search = window.document.querySelector<HTMLInputElement>("input[type=search]")!
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!
  await act(async () => {
    setValue.call(search, "SAM@")
    search.dispatchEvent(new window.Event("input", { bubbles: true }))
  })
  expect(names()).toEqual(["Sam Okafor"])
  await act(async () => {
    setValue.call(search, "zed")
    search.dispatchEvent(new window.Event("input", { bubbles: true }))
  })
  expect(text()).toContain("No one matches “zed”.")
  await act(async () => {
    setValue.call(search, "ana")
    search.dispatchEvent(new window.Event("input", { bubbles: true }))
  })
  await act(async () => click(window.document.querySelector("tbody tr td:nth-child(4)")))
  expect(navigate).toHaveBeenCalledWith("/admin/people/ana%40example.com")
})

it("shows a person's counts, credits and agents, never what their decks hold", async () => {
  const { asked, load } = loader(sampleOverview, samplePeople, samplePerson)
  await act(async () =>
    root.render(
      <AdminPage
        notFound={<NotFoundPage kind="address" />}
        path="/admin/people/ana%40example.com"
        navigate={() => undefined}
        load={load}
      />,
    ),
  )
  expect(asked).toContain("person true ana@example.com")
  expect(window.document.querySelector("h1")?.textContent).toBe("Ana Ruiz")
  expect(text()).toContain("ana@example.com, signed up before dates were kept")
  for (const line of ["3 Aira turns, $0.18", "12 deck edits", "Claude Code: 8 runs", "Connected Codex", "Made 2 decks"])
    expect(text()).toContain(line)
  expect(text()).toContain("$2.35 of $4.00")
  expect(text()).toContain("Copy email")
  expect(text()).toContain("No credits added yet.")
})

function button(words: string, within: ParentNode = window.document): HTMLButtonElement | undefined {
  return [...within.querySelectorAll("button")].find((each) => each.textContent?.trim() === words)
}

it("adds credits once from the dialog, shows the history and explains a refused take back", async () => {
  const { asked, load } = loader(sampleOverview, samplePeople, samplePerson)
  await act(async () =>
    root.render(
      <AdminPage
        notFound={<NotFoundPage kind="address" />}
        path="/admin/people/ana%40example.com"
        navigate={() => undefined}
        load={load}
      />,
    ),
  )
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
  await act(async () =>
    root.render(
      <AdminPage
        notFound={<NotFoundPage kind="address" />}
        path="/admin/people/ana%40example.com"
        navigate={() => undefined}
        load={load}
      />,
    ),
  )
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
  await act(async () =>
    root.render(
      <AdminPage
        notFound={<NotFoundPage kind="address" />}
        path="/admin/people/nobody%40example.com"
        navigate={() => undefined}
        load={load}
      />,
    ),
  )
  expect(text()).toContain("No one has this email.")
})

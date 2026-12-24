import type { AdminFeedback, AdminFeedbackAnswer } from "@airdesign/catalog"
import { act } from "react"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body><div></div></body></html>", {
  url: "https://studio.example.com/admin/feedback",
  pretendToBeVisual: true,
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  navigator: window.navigator,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  MouseEvent: window.MouseEvent,
  IS_REACT_ACT_ENVIRONMENT: true,
  requestAnimationFrame: (run: FrameRequestCallback) => setTimeout(() => run(0), 0),
  cancelAnimationFrame: (id: number) => clearTimeout(id),
  fetch: async () => Response.json({ ok: true, account: { email: "kai@example.com", name: "Kai" } }),
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { toast } = await import("@/components/ui/toast")
const { withHandled } = await import("./admin-feedback-lists")
const { AdminPage } = await import("./admin-page")
const { sampleFeedback } = await import("./admin-feedback-sample")
const { sampleHealth } = await import("./admin-health-sample")
const { sampleDesk, sampleOverview, sampleServices } = await import("./admin-sample")

const host = window.document.querySelector("div")!
const links = [...sampleServices.links].map(([issue, link]) => ({ issue, link }))
const handled = { at: "2026-12-23T03:40:00Z", by: "kai@example.com" }
let root = createRoot(host)
let asked: { id: string; handled: boolean; once: string }[] = []
let overviews = 0
let answer: (ask: { handled: boolean }) => Promise<AdminFeedbackAnswer | undefined>
let overviewFails = false
let server: AdminFeedback
let linkAsks = 0
let linksHeld = false

beforeEach(() => {
  vi.useFakeTimers()
  asked = []
  server = sampleFeedback
  overviews = 0
  overviewFails = false
  linkAsks = 0
  linksHeld = false
  answer = async (ask) => ({ ok: true, handled: ask.handled ? handled : null })
})

afterEach(async () => {
  await act(async () => {
    toast.dismiss()
    vi.runAllTimers()
  })
  await act(async () => root.unmount())
  vi.useRealTimers()
  root = createRoot(host)
})

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

async function show(
  feedback: AdminFeedback | undefined = sampleFeedback,
  path = "/admin/feedback",
  reads?: () => Promise<AdminFeedback>,
) {
  let onces = 0
  const load = {
    ...sampleDesk,
    once: () => `once-${String((onces += 1))}`,
    overview: async () => {
      overviews += 1
      return overviewFails ? undefined : sampleOverview
    },
    people: async () => undefined,
    waitlist: async () => undefined,
    person: async () => undefined,
    aira: async () => undefined,
    agents: async () => undefined,
    agentUse: async () => undefined,
    service: async () => undefined,
    personService: async () => undefined,
    health: async () => sampleHealth,
    healthService: async () => undefined,
    storage: async () => undefined,
    storageSignals: async () => undefined,
    feedbackLinks: async () => {
      linkAsks += 1
      return linksHeld ? new Promise<undefined>(() => undefined) : { links }
    },
    feedback: reads ?? (async () => (feedback === sampleFeedback ? server : feedback)),
    changes: async () => undefined,
    handleFeedback: async (ask: (typeof asked)[number]) => {
      asked.push(ask)
      const answered = await answer(ask)
      if (answered?.ok === true) server = withHandled(server, ask.id, answered.handled)
      return answered
    },
  }
  await act(async () =>
    root.render(<AdminPage path={path} navigate={() => undefined} notFound={<p>Page not found</p>} load={load} />),
  )
}

const page = () => window.document.body.textContent ?? ""
const names = (list: string) =>
  [...host.querySelectorAll(`[data-feedback-list="${list}"] li a[href^="/admin/people/"]`)].map(
    (each) => each.textContent,
  )
const control = (words: string) =>
  [...window.document.querySelectorAll<HTMLElement>("button")].find(
    (each) => (each.getAttribute("aria-label") ?? each.textContent?.trim()) === words,
  )
const navCount = () => host.querySelector('nav a[href="/admin/feedback"]')?.textContent

const settle = () => act(async () => vi.advanceTimersByTime(20))

async function wait(time: number) {
  for (let step = 0; step < 4; step += 1) await act(async () => vi.advanceTimersByTime(time / 4))
}

async function press(words: string) {
  const found = control(words)
  if (found === undefined) throw new Error(`No button says ${words}`)
  found.focus()
  await act(async () => found.click())
  await settle()
}

it("shows open feedback first with its full words, sender, place, time and Linear issue", async () => {
  await show()
  expect(names("open")).toEqual(["Ana Ruiz", "Ben Ito", "noname"])
  expect(names("handled")).toEqual(["Mia Chen"])
  expect(navCount()).toBe("Feedback3")
  const [first, second, third] = host.querySelectorAll("[data-feedback]")
  expect(first?.textContent).toContain("I expected it to follow, like the text does.")
  expect(first?.textContent).toContain("Sent from the editor, version 3e75676")
  expect(first?.querySelector('a[target="_blank"]')?.getAttribute("href")).toBe(
    "https://linear.example.com/issue/AD-12",
  )
  expect(first?.querySelector('a[href^="mailto:"]')?.getAttribute("href")).toContain("mailto:ana@example.com?")
  expect(second?.textContent).toContain("Sent by their agent, version 3e75676")
  expect(third?.querySelector("p")?.textContent).toBe(sampleFeedback.open.items[2]?.words)
  expect(page()).toContain("Handled by kai@example.com")
})

it("moves an item to Handled once, moves on to the next one, and brings it back with Undo", async () => {
  await show()
  const mark = "Mark as handled, feedback from Ana Ruiz"
  const button = control(mark)!
  button.focus()
  await act(async () => {
    button.click()
    button.click()
  })
  await settle()
  const { id } = sampleFeedback.open.items[0]!
  expect(asked).toEqual([{ id, handled: true, once: "once-1" }])
  expect(names("open")).toEqual(["Ben Ito", "noname"])
  expect(names("handled")).toEqual(["Ana Ruiz", "Mia Chen"])
  expect(navCount()).toBe("Feedback2")
  expect(overviews).toBe(2)
  expect(window.document.activeElement?.getAttribute("aria-label")).toBe("Mark as handled, feedback from Ben Ito")
  await press("Undo")
  expect(asked.at(-1)).toMatchObject({ id, handled: false })
  expect(names("open")).toEqual(["Ana Ruiz", "Ben Ito", "noname"])
  expect(names("handled")).toEqual(["Mia Chen"])
})

it("shows the words at once, leaves room for a Linear link and fills it in when Linear answers", async () => {
  linksHeld = true
  await show()
  expect(names("open")).toHaveLength(3)
  expect(host.querySelector('[data-feedback] a[target="_blank"]')?.parentElement?.className).toContain("invisible")
  expect(host.querySelectorAll('[data-feedback] a[target="_blank"][href]')).toHaveLength(0)
})

it("keeps the Linear links and does not ask for them again when an item is marked", async () => {
  await show()
  await press("Mark as handled, feedback from Ana Ruiz")
  expect(linkAsks).toBe(1)
  expect(host.querySelectorAll('[data-feedback-list="handled"] a[target="_blank"][href]')).toHaveLength(2)
})

it("keeps the marked list when it cannot be read again", async () => {
  let reads = 0
  await show(sampleFeedback, "/admin/feedback", async () => {
    reads += 1
    return (reads === 1 ? server : undefined) as AdminFeedback
  })
  await press("Mark as handled, feedback from Ana Ruiz")
  expect(reads).toBe(2)
  expect(names("open")).toEqual(["Ben Ito", "noname"])
})

it("asks again from Try again when the list could not be read", async () => {
  let reads = 0
  await show(sampleFeedback, "/admin/feedback", async () => {
    reads += 1
    return (reads === 1 ? undefined : server) as AdminFeedback
  })
  expect(page()).toContain("Unable to load this page.")
  await press("Try again")
  expect(names("open")).toHaveLength(3)
})

it("reopens handled feedback into its place by time", async () => {
  await show()
  await press("Reopen, feedback from Mia Chen")
  expect(names("open")).toEqual(["Ana Ruiz", "Ben Ito", "noname", "Mia Chen"])
  expect(page()).toContain("Nothing is marked as handled yet.")
})

it("keeps the item, says that a change failed and sends the same request again", async () => {
  await show()
  answer = async () => undefined
  await press("Mark as handled, feedback from Ana Ruiz")
  expect(page()).toContain("Unable to change the feedback from Ana Ruiz. Check your connection.")
  expect(names("open")).toHaveLength(3)
  answer = async () => ({ ok: true, handled })
  await press("Try again")
  expect(asked[1]).toEqual(asked[0])
  expect(names("open")).toHaveLength(2)
  await wait(1000)
  expect(page()).not.toContain("Unable to change")
})

it("says when the feedback went with its account", async () => {
  await show()
  answer = async () => ({ ok: false, refusal: "gone" })
  await press("Mark as handled, feedback from Ana Ruiz")
  await press("Mark as handled, feedback from Ana Ruiz")
  expect(page().split("was deleted with its account")).toHaveLength(2)
  await wait(12_000)
  expect(page()).not.toContain("was deleted with its account")
})

it("says that a change failed after the admin moved to another page", async () => {
  await show()
  let reply: (value: undefined) => void = () => undefined
  answer = () => new Promise((resolve) => (reply = resolve))
  await press("Mark as handled, feedback from Ana Ruiz")
  await show(sampleFeedback, "/admin")
  await act(async () => reply(undefined))
  await settle()
  expect(page()).toContain("Unable to change the feedback from Ana Ruiz.")
})

it("keeps a mark when a list asked for before it arrives late", async () => {
  await show()
  await show(sampleFeedback, "/admin")
  const waiting: ((list: AdminFeedback) => void)[] = []
  await show(sampleFeedback, "/admin/feedback", () => new Promise((resolve) => waiting.push(resolve)))
  await press("Mark as handled, feedback from Ana Ruiz")
  await act(async () => waiting[0]?.(sampleFeedback))
  expect(names("open")).toEqual(["Ben Ito", "noname"])
  await act(async () => waiting[1]?.(server))
  expect(names("open")).toEqual(["Ben Ito", "noname"])
})

it("keeps the keyboard in the list when a newer list moves the row before its own answer comes", async () => {
  await show()
  const replies: (() => void)[] = []
  answer = (ask) =>
    new Promise((resolve) => replies.push(() => resolve({ ok: true, handled: ask.handled ? handled : null })))
  await press("Mark as handled, feedback from Ben Ito")
  await press("Mark as handled, feedback from Ana Ruiz")
  server = withHandled(server, sampleFeedback.open.items[0]!.id, handled)
  await act(async () => replies[0]?.())
  await settle()
  expect(names("open")).toEqual(["noname"])
  await act(async () => replies[1]?.())
  await settle()
  expect(window.document.activeElement?.getAttribute("aria-label")).toBe("Mark as handled, feedback from noname")
})

it("shows that another admin opened it again when a repeated mark changes nothing", async () => {
  await show()
  answer = async () => ({ ok: true, handled: null })
  await press("Mark as handled, feedback from Ana Ruiz")
  expect(names("open")).toHaveLength(3)
  expect(control("Undo")).toBeUndefined()
})

it("keeps the new count and drops the item from the Overview when the counts cannot be read again", async () => {
  await show()
  overviewFails = true
  await press("Mark as handled, feedback from Ana Ruiz")
  await show(sampleFeedback, "/admin/people")
  expect(navCount()).toBe("Feedback2")
  await show(sampleFeedback, "/admin")
  expect(navCount()).toBe("Feedback2")
  expect(page()).toContain("From sign-up to their own agent")
  expect(page()).toContain("insert() refused a table with 14 rows")
  expect(page().split("The bar chart keeps its old colors")).toHaveLength(2)
  await press("Undo")
  expect(navCount()).toBe("Feedback3")
})

it("stays on the page when the counts cannot be read again after a change", async () => {
  await show()
  overviewFails = true
  await press("Mark as handled, feedback from Ana Ruiz")
  expect(overviews).toBe(2)
  expect(names("open")).toEqual(["Ben Ito", "noname"])
})

it("says on Health that the database did not answer when the counts cannot be read again after a change", async () => {
  await show()
  overviewFails = true
  await press("Mark as handled, feedback from Ana Ruiz")
  await show(sampleFeedback, "/admin/health")
  expect(page()).toContain("Couldn’t read AirDesign’s database")
  overviewFails = false
  await press("Try again")
  expect(page()).not.toContain("Couldn’t read AirDesign’s database")
})

it("says when nothing is open, and how many are left out of a long list", async () => {
  await show({ hidden: 0, open: { total: 0, items: [] }, handled: { ...sampleFeedback.handled, total: 412 } })
  expect(page()).toContain("Nothing is open.")
  expect(page()).toContain("Showing the newest 1 of 412.")
  expect(navCount()).toBe("Feedback")
})

it("says so when the list cannot be read", async () => {
  await show(null as unknown as undefined)
  expect(page()).toContain("Unable to load this page.")
})

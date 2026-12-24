import type { AdminAira, AdminCredits, AdminOverview, AdminPeople, AdminPersonView } from "@airdesign/catalog"
import { act } from "react"
import { afterAll, afterEach, vi } from "vitest"
import type { HealthServices } from "../admin-health"
import type { AdminLoader } from "../admin-load"
import type { OverviewServices, PersonServices } from "../admin-services"

const module = "jsdom"
const { JSDOM } = await import(module)
export const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body><div></div></body></html>", {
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
const { AdminPage } = await import("../admin-page")
const { NotFoundPage } = await import("@/decks/not-found-page")
const { sampleAgents, sampleAgentUse } = await import("../admin-agents-sample")
const { sampleCreditHistory, samplePersonServices, sampleServices, sampleStorage, sampleStorageSignals } =
  await import("../admin-sample")
const { sampleWaitlist } = await import("../admin-waitlist-sample")
const { sampleHealth, sampleHealthServices } = await import("../admin-health-sample")

const host = window.document.querySelector("div")!
let root = createRoot(host)

afterEach(async () => {
  window.sessionStorage.clear()
  await act(async () => root.unmount())
  root = createRoot(host)
})

afterAll(() => {
  window.close()
})

type Answers = { readonly [name: string]: unknown }

function answersOf({ links, ...services }: OverviewServices | PersonServices): Answers {
  const issues = [...links].map(([issue, link]) => ({ issue, link }))
  return {
    ...Object.fromEntries(Object.entries(services).map(([name, { source }]) => [name, source])),
    linear: { links: issues },
  }
}

export function loader(
  overview: AdminOverview | undefined,
  people?: AdminPeople,
  person?: AdminPersonView,
  services: OverviewServices = sampleServices,
  healthServices: HealthServices = sampleHealthServices,
  aira?: AdminAira,
  personServices: PersonServices = samplePersonServices,
) {
  const asked: string[] = []
  let onces = 0
  const added: AdminCredits = { credits: 1000, creditHistory: sampleCreditHistory.slice(0, 1) }
  const load: AdminLoader = {
    once: () => `once-${++onces}`,
    addCredits: async (ask) => {
      asked.push(`add ${JSON.stringify(ask)}`)
      return { kind: "done", ...added }
    },
    takeBack: async (ask) => {
      asked.push(`take ${JSON.stringify(ask)}`)
      return { kind: "refused", refusal: "spent" }
    },
    overview: async (hideTeam, days) => {
      asked.push(`overview ${String(hideTeam)} ${String(days)}`)
      return overview
    },
    agents: async (hideTeam, days) => {
      asked.push(`agents ${String(hideTeam)} ${String(days)}`)
      return overview && { ...sampleAgents, hideTeam, period: { ...sampleAgents.period, days } }
    },
    agentUse: async (hideTeam, days) => {
      asked.push(`agent use ${String(hideTeam)} ${String(days)}`)
      return overview && (sampleAgentUse.source as never)
    },
    people: async (hideTeam) => {
      asked.push(`people ${String(hideTeam)}`)
      return people
    },
    waitlist: async (hideTeam) => {
      asked.push(`waitlist ${String(hideTeam)}`)
      return overview && sampleWaitlist
    },
    person: async (hideTeam, email) => {
      asked.push(`person ${String(hideTeam)} ${email}`)
      return person
    },
    handleFeedback: async () => undefined,
    feedback: async () => undefined,
    feedbackLinks: async () => undefined,
    changes: async () => undefined,
    aira: async (hideTeam, days) => {
      asked.push(`aira ${String(hideTeam)} ${String(days)}`)
      return aira
    },
    health: async () => {
      asked.push("health")
      return overview && sampleHealth
    },
    healthService: async (service) => {
      asked.push(`health ${service}`)
      return overview && (healthServices[service].source as never)
    },
    storage: async () => {
      asked.push("storage")
      return overview && sampleStorage
    },
    storageSignals: async () => {
      asked.push("storage signals")
      return overview && (sampleStorageSignals.source as never)
    },
    service: async (service, hideTeam, days) => {
      asked.push(`${service} ${String(hideTeam)} ${String(days)}`)
      return overview && (answersOf(services)[service] as never)
    },
    personService: async (service, _hideTeam, email) => {
      asked.push(`${service} ${email}`)
      return person && (answersOf(personServices)[service] as never)
    },
  }
  return { asked, load }
}

export function held<Data>() {
  let answer: (data: Data | undefined) => void = () => undefined
  const promise = new Promise<Data | undefined>((resolve) => (answer = resolve))
  return { promise, answer }
}

export async function show(load: AdminLoader, path = "/admin", navigate: (path: string) => void = () => undefined) {
  await act(async () =>
    root.render(<AdminPage notFound={<NotFoundPage kind="address" />} path={path} navigate={navigate} load={load} />),
  )
}

export async function leave() {
  await act(async () => root.unmount())
  root = createRoot(host)
}

export const panel = (name: string) => window.document.querySelector(`[data-service="${name}"]`)

export function text() {
  return host.textContent ?? ""
}

export function click(element: Element | null | undefined) {
  if (!element) throw new Error("Nothing to click")
  element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }))
}

export function button(words: string, within: ParentNode = window.document): HTMLButtonElement | undefined {
  return [...within.querySelectorAll("button")].find((each) => each.textContent?.trim() === words)
}

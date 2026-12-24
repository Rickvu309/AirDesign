import { adminPaths, adminStages, type AdminPeople, type AdminPerson, type AdminStage } from "@airdesign/catalog"
import { displayName } from "./admin-nav"

export type PeopleSort =
  | "name"
  | "stage"
  | "signed-up"
  | "last-active"
  | "active-days"
  | "decks"
  | "aira-turns"
  | "aira-cost"
  | "agents"

type Order = {
  readonly first: "up" | "down"
  readonly missing?: (person: AdminPerson) => boolean
  readonly compare: (a: AdminPerson, b: AdminPerson) => number
}

const words = new Intl.Collator("en", { sensitivity: "base", numeric: true })

function amount(read: (person: AdminPerson) => number): Order {
  return { first: "down", compare: (a, b) => read(a) - read(b) }
}

function date(read: (person: AdminPerson) => string | null): Order {
  return {
    first: "down",
    missing: (person) => read(person) === null,
    compare: (a, b) => Date.parse(read(a) ?? "") - Date.parse(read(b) ?? ""),
  }
}

const orders = {
  name: { first: "up", compare: (a, b) => words.compare(displayName(a), displayName(b)) },
  stage: { first: "up", compare: (a, b) => adminStages.indexOf(a.stage) - adminStages.indexOf(b.stage) },
  "signed-up": date((person) => person.signedUp),
  "last-active": date((person) => person.lastActive),
  "active-days": amount((person) => person.activeDays),
  decks: amount((person) => person.decks),
  "aira-turns": amount((person) => person.airaTurns),
  "aira-cost": amount((person) => person.airaCost),
  agents: amount((person) => person.agents.length),
} satisfies Record<PeopleSort, Order>

export type PeopleAsk = {
  readonly search: string
  readonly stage: AdminStage | undefined
  readonly aira: boolean
  readonly agent: boolean
  readonly sort: PeopleSort
  readonly direction: "up" | "down"
}

export const everyone: PeopleAsk = {
  search: "",
  stage: undefined,
  aira: false,
  agent: false,
  sort: "last-active",
  direction: "down",
}

function isSort(value: string | null): value is PeopleSort {
  return value !== null && Object.hasOwn(orders, value)
}

export function sortedBy(ask: PeopleAsk, sort: PeopleSort): PeopleAsk {
  const direction = ask.sort !== sort ? orders[sort].first : ask.direction === "up" ? "down" : "up"
  return { ...ask, sort, direction }
}

export function peopleAskRead(search: string): PeopleAsk {
  const params = new URLSearchParams(search)
  const asked = params.get("sort")
  const sort = isSort(asked) ? asked : everyone.sort
  const direction = params.get("order")
  return {
    search: params.get("q") ?? "",
    stage: adminStages.find((stage) => stage === params.get("stage")),
    aira: params.get("aira") === "yes",
    agent: params.get("agent") === "yes",
    sort,
    direction: direction === "up" || direction === "down" ? direction : orders[sort].first,
  }
}

export function peopleAddress(ask: PeopleAsk): string {
  const params = new URLSearchParams()
  if (ask.stage !== undefined) params.set("stage", ask.stage)
  if (ask.aira) params.set("aira", "yes")
  if (ask.agent) params.set("agent", "yes")
  if (ask.sort !== everyone.sort) params.set("sort", ask.sort)
  if (ask.direction !== orders[ask.sort].first) params.set("order", ask.direction)
  if (ask.search !== "") params.set("q", ask.search)
  const text = params.toString()
  return text === "" ? adminPaths.people : `${adminPaths.people}?${text}`
}

export function filtered(ask: PeopleAsk): boolean {
  return ask.stage !== undefined || ask.aira || ask.agent || ask.search.trim() !== ""
}

export type PeopleList = {
  readonly shown: readonly AdminPerson[]
  readonly counts: Readonly<Record<AdminStage | "all" | "aira" | "agent", number>>
}

export function peopleList(people: AdminPeople["people"], ask: PeopleAsk): PeopleList {
  const needle = ask.search.trim().toLowerCase()
  const counts = { all: 0, new: 0, active: 0, quiet: 0, "never-started": 0, aira: 0, agent: 0 }
  const shown: AdminPerson[] = []
  for (const person of people) {
    if (!person.name.toLowerCase().includes(needle) && !person.email.toLowerCase().includes(needle)) continue
    const stage = ask.stage === undefined || person.stage === ask.stage
    const aira = !ask.aira || person.airaTurns > 0
    const agent = !ask.agent || person.agents.length > 0
    if (aira && agent) {
      counts.all += 1
      counts[person.stage] += 1
    }
    if (stage && agent && person.airaTurns > 0) counts.aira += 1
    if (stage && aira && person.agents.length > 0) counts.agent += 1
    if (stage && aira && agent) shown.push(person)
  }
  const { missing, compare }: Order = orders[ask.sort]
  const turn = ask.direction === "up" ? 1 : -1
  shown.sort(
    (a, b) =>
      (missing === undefined ? 0 : Number(missing(a)) - Number(missing(b))) ||
      turn * compare(a, b) ||
      words.compare(a.email, b.email),
  )
  return { shown, counts }
}

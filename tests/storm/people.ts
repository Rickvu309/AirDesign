import * as doom from "@airdesign/doom"
import { openDoomDeck, type DoomDeck, type DoomRemote } from "@airdesign/live"
import { startRules, variablesOf } from "@airdesign/taste"
import { card, deckName, frame, layers, placed, slide, title, under, words } from "./deck.js"
import { isShown, type Finding, type Made, type Tracked } from "./rules.js"
import type { Schedule } from "./schedule.js"
import { deviceOf, wireTo, type Device } from "./stand-ins.js"

export type Page = {
  readonly name: string
  deck?: DoomDeck
  alive: boolean
  readonly follow: AbortController
  lastRev: number
  held: number
  made: Made[]
}

export type Person = {
  readonly name: string
  online: boolean
  readonly device: Device
  page?: Page
  readonly pages: Page[]
  readonly tracked: Map<string, Tracked>
}

export type Crowd = ReturnType<typeof crowdOf>

const estimate = doom.measureWith({})
const epoch = 1_800_000_000_000

const resultText = (result: unknown): string => {
  const value = result as {
    ok: boolean
    reason?: string
    refused?: { refused?: string }
    once?: string
    unchanged?: boolean
  }
  if (value.ok) return value.unchanged === true ? "unchanged" : `ok ${value.once ?? ""}`
  return `${value.reason ?? "refused"}${value.refused?.refused === undefined ? "" : ` ${value.refused.refused}`}`
}

export const personKinds = 13

const paint = (choice: number) => [{ kind: "solid", color: { var: `accent${String((choice % 6) + 1)}` } }]

const restyled = (node: doom.NodeId, choice: number, value: string): doom.Write[] => [
  { node, prop: "name", value },
  { node, prop: "fills", value: paint(choice) },
  { node, prop: "opacity", value: ((choice % 9) + 1) / 10 },
]

export function crowdOf(
  schedule: Schedule,
  server: DoomRemote,
  names: readonly string[],
  found: (finding: Omit<Finding, "step">) => void,
) {
  const people: Person[] = names.map((name) => ({
    name,
    online: true,
    device: deviceOf(schedule, name),
    pages: [],
    tracked: new Map(),
  }))
  let pageCount = 0

  function open(person: Person) {
    const page: Page = {
      name: `${person.name}${String((pageCount += 1))}`,
      alive: true,
      follow: new AbortController(),
      lastRev: 0,
      held: 0,
      made: [],
    }
    person.page = page
    person.pages.push(page)
    let minted = 0
    const remote = wireTo(schedule, server, {
      name: page.name,
      online: () => person.online,
      alive: () => page.alive,
      held: (change) => (page.held += change),
    })
    const never = new Promise<void>(() => undefined)
    openDoomDeck(remote, deckName, {
      client: page.name,
      once: () => `${page.name}-${String((minted += 1))}`,
      storage: {
        read: () => person.device.read(),
        write: (changed) => (page.alive ? person.device.write(changed) : never),
        drop: () => (page.alive ? person.device.drop() : Promise.resolve()),
      },
      now: () => epoch + schedule.now(),
      pause: (ms: number, signal?: AbortSignal) =>
        new Promise<void>((resolve) => {
          schedule.enqueue(`${page.name} pause ${String(ms)}`, resolve)
          signal?.addEventListener("abort", () => resolve(), { once: true })
        }),
      slices: {
        now: schedule.work,
        nextTask: () => new Promise<void>((resolve) => schedule.enqueue(`${page.name} replay slice`, resolve)),
      },
    }).then(
      (opened) => {
        if (!page.alive) return
        if (!opened.ok) return found({ rule: "settles", detail: `${page.name} open refused ${opened.refusal}` })
        page.deck = opened.deck
        void opened.deck.sync()
        void opened.deck.follow(page.follow.signal)
      },
      () => {
        if (!page.alive) return
        schedule.count("open-failed")
        page.alive = false
        schedule.enqueue(`${page.name} opens again`, () => {
          if (person.page === page) open(person)
        })
      },
    )
  }

  function leave(person: Person, how: "reload" | "crash") {
    const page = person.page
    if (page === undefined) return
    page.alive = false
    page.follow.abort()
    if (how === "reload") {
      person.device.flush()
      for (const entry of person.tracked.values()) if (!entry.excused) entry.kept = true
    } else {
      person.device.crash()
      for (const entry of person.tracked.values()) if (!entry.kept) entry.excused = true
    }
    open(person)
  }

  function track(person: Person, what: string, pressed: boolean, result: unknown) {
    const sent = result as { readonly ok: boolean; readonly once?: string; readonly saved?: Promise<unknown> }
    if (!sent.ok || sent.once === undefined || sent.saved === undefined) return
    const entry: Tracked = { what, pressed, kept: false, excused: false }
    person.tracked.set(sent.once, entry)
    void sent.saved.then(() => (entry.kept = true))
  }

  function act(person: Person, kind: number, choice: number, runs: readonly string[]) {
    const page = person.page
    const label = (text: string) => schedule.note(`  ${page?.name ?? person.name} ${text}`)
    schedule.count(`act-${String(kind)}`)
    if (kind === 9) {
      person.online = !person.online
      return label(person.online ? "online" : "offline")
    }
    if (kind === 10 || kind === 11) {
      label(kind === 10 ? "reload" : "crash")
      return leave(person, kind === 10 ? "reload" : "crash")
    }
    const deck = page?.deck
    if (deck === undefined) return label("(still opening)")
    const targets = layers(deck.view())
    const target = targets[choice % targets.length] ?? card
    const value = `${person.name}${String(choice)}`
    const push = (what: string, writes: doom.Write[]) => {
      const before = deck.view()
      const seen = deck.server().rev
      const result = deck.push(writes)
      if (result.ok && "once" in result) page?.made.push({ once: result.once, before, seen, writes })
      label(`${what} ${JSON.stringify(writes.map((write) => [write.node, write.prop]))} -> ${resultText(result)}`)
      track(person, what, false, result)
    }
    if (kind === 0) return push("rename", [{ node: target, prop: "name", value }])
    if (kind === 1) return push("move", [{ node: target, prop: "box", value: placed(choice) }])
    if (kind === 2) return push("type", [{ node: title, prop: "text", value: words(value) }])
    if (kind === 3) {
      const made = deck.mint()
      return push("create", [
        { node: made, prop: "type", value: "shape" },
        { node: made, prop: "parent", value: under(choice % 2 === 0 ? slide : frame) },
        { node: made, prop: "box", value: placed(choice) },
      ])
    }
    if (kind === 4) return push("delete", [{ node: choice % 3 === 0 ? frame : target, prop: "parent", value: null }])
    if (kind === 5)
      return push("reparent", [
        { node: card, prop: "parent", value: under(choice % 2 === 0 ? frame : slide) },
        ...(choice % 4 < 2 ? [] : [{ node: card, prop: "fills" as const, value: paint(choice) }]),
      ])
    if (kind === 12) {
      const other = targets[(choice + 1) % targets.length] ?? target
      return push("restyle", [
        ...restyled(target, choice, value),
        ...(other === target ? [] : restyled(other, choice + 1, `${value}b`)),
        { node: target, prop: "box", value: placed(choice) },
      ])
    }
    if (kind === 6 || kind === 7) {
      if (page !== undefined) page.made = []
      const result = kind === 6 ? deck.undo() : deck.redo()
      label(`${kind === 6 ? "undo" : "redo"} -> ${resultText(result)}`)
      if (!result.ok && result.reason === "refused") schedule.count(`refused-${result.refused.refused}`)
      return track(person, kind === 6 ? "undo" : "redo", true, result)
    }
    const run = runs.at(-1)
    if (run === undefined) return label("undo run (none)")
    label(`undo run ${run}`)
    void deck.undoRun(run).then((result) => {
      schedule.note(`  ${page?.name ?? person.name} undo run ${run} -> ${resultText(result)}`)
      if (result.ok && page !== undefined) page.made = []
      track(person, "undo run", true, result)
    })
  }

  return { people, open, leave, act, resultText }
}

function agentWrites(target: doom.NodeId, choice: number, made: number): doom.Write[] {
  const kind = Math.floor(choice / 4) % 4
  if (kind === 0) return [{ node: target, prop: "name", value: `agent${String(made)}` }]
  if (kind === 1) return [{ node: target, prop: "box", value: placed(500 + made) }]
  if (kind === 2) return [{ node: target, prop: "fills", value: paint(made) }]
  if (target === frame) return [{ node: target, prop: "fills", value: paint(made) }]
  return [
    { node: target, prop: "parent", value: under(Math.floor(choice / 16) % 2 === 0 ? frame : slide) },
    { node: target, prop: "fills", value: paint(made) },
  ]
}

export function agentOf(schedule: Schedule, server: DoomRemote) {
  const runs: string[] = []
  let current: string | undefined
  let made = 0
  async function act(choice: number) {
    schedule.count("act-agent")
    const opened = await server.open({ deck: deckName })
    if (!opened.ok) return
    const fold = opened.fold
    const shown = layers(fold).filter((node) => isShown(fold, node))
    const target = shown[choice % Math.max(1, shown.length)]
    let phase: "start" | "stop" | undefined
    if (current === undefined) {
      current = `run${String(runs.length + 1)}`
      runs.push(current)
      phase = "start"
    } else if (choice % 4 === 3) phase = "stop"
    const writes: doom.Write[] =
      phase === "stop" || target === undefined ? [] : agentWrites(target, choice, (made += 1))
    const run = current
    if (phase === "stop") current = undefined
    schedule.note(
      `  agent ${phase ?? "write"} ${run} ${JSON.stringify(writes.map((write) => [write.node, write.prop]))}`,
    )
    const landing = doom.land(fold, writes, {
      author: { kind: "agent", id: "aira", run },
      once: `agent-${String((made += 1))}`,
      measure: estimate,
      starts: startRules,
      variables: variablesOf,
      ...(phase === undefined ? {} : { phase }),
    })
    if (doom.isRefusal(landing)) return schedule.count("agent-refused")
    const answer = await server.edit({ deck: deckName, edit: landing.edit })
    if (!answer.ok) schedule.count("agent-refused")
  }
  return { runs, act }
}

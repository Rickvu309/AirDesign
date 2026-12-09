import * as doom from "@airdesign/doom"
import { openDoomDeck, type DoomDeck, type DoomRemote } from "@airdesign/live"
import { placementRules, startRules, variablesOf } from "@airdesign/taste"
import { blockRoots, intentWrites, placedPiece, rebuilt, recolour, restyle, skippedBlock } from "./blocks.js"
import { holdsSaved, savedStep } from "./saved-blocks.js"
import { card, deckName, deckNode, frame, layers, placed, slide, title, under, words } from "./deck.js"
import { marked, type Ledger, type Marks } from "./ledger.js"
import { handsOf, isShown, type Finding, type Hand, type Made, type Tracked } from "./rules.js"
import { agentActs, blockActs, plainActs, plainKinds, type Operation } from "./operations.js"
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
  clipboard?: doom.Clipboard
}

type Push = (
  what: Operation,
  writes: readonly doom.Write[],
  marks?: Omit<Marks, "hand"> & { readonly hand?: readonly doom.Write[] },
  named?: string,
) => void

const pick = <T>(list: readonly T[], choice: number): T | undefined => list[choice % Math.max(1, list.length)]

const shownLayers = (fold: doom.Doom, root: doom.NodeId) =>
  doom.descendantsOf(fold, root).filter((node) => isShown(fold, node.id))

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

const slideLimit = 7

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
  ledger: Ledger,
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
      serverRev: () => ledger.landings.reduce((most, landing) => Math.max(most, landing.rev), 1),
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
    schedule.count(`act-${kind < plainKinds ? plainActs[kind]! : blockActs[kind - plainKinds]!}`)
    if (kind === 9) {
      person.online = !person.online
      schedule.count("op-offline or online")
      return label(person.online ? "online" : "offline")
    }
    if (kind === 10 || kind === 11) {
      schedule.count(`op-${kind === 10 ? "reload" : "crash"}`)
      label(kind === 10 ? "reload" : "crash")
      return leave(person, kind === 10 ? "reload" : "crash")
    }
    const deck = page?.deck
    if (deck === undefined) return label("(still opening)")
    const targets = layers(deck.view())
    const target = targets[choice % targets.length] ?? card
    const value = `${person.name}${String(choice)}`
    const push: Push = (what, writes, marks = { hand: writes }, named = what) => {
      schedule.count(`op-${what}`)
      const before = deck.view()
      const seen = deck.server().rev
      const hand = handsOf(before, marks.hand ?? [])
      const result = deck.push(writes)
      if (result.ok && "once" in result) {
        page?.made.push({ once: result.once, before, seen, writes })
        marked(ledger, result.once, { ...marks, hand })
      }
      label(
        `${named} ${JSON.stringify(writes.map((write) => [write.node, write.prop]).slice(0, 8))} -> ${resultText(result)}`,
      )
      track(person, what, false, result)
    }
    if (kind >= plainKinds) return blockAct(person, deck, kind - plainKinds, choice, push, label)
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
      schedule.count(`op-${kind === 6 ? "undo" : "redo"}`)
      const result = kind === 6 ? deck.undo() : deck.redo()
      if (result.ok) ledger.undos.add(result.once)
      label(`${kind === 6 ? "undo" : "redo"} -> ${resultText(result)}`)
      if (!result.ok && result.reason === "refused") schedule.count(`refused-${result.refused.refused}`)
      return track(person, kind === 6 ? "undo" : "redo", true, result)
    }
    const run = runs.at(-1)
    if (run === undefined) return label("undo run (none)")
    label(`undo run ${run}`)
    schedule.count("op-undo run")
    void deck.undoRun(run).then((result) => {
      schedule.note(`  ${page?.name ?? person.name} undo run ${run} -> ${resultText(result)}`)
      if (result.ok) ledger.undos.add(result.once)
      if (result.ok && page !== undefined) page.made = []
      track(person, "undo run", true, result)
    })
  }

  function blockAct(
    person: Person,
    deck: DoomDeck,
    kind: number,
    choice: number,
    push: Push,
    label: (text: string) => void,
  ) {
    const view = deck.view()
    const roots = blockRoots(view).filter((root) => isShown(view, root))
    const compiled = (what: Operation, named: string, intent: doom.Intent | undefined, marks: Omit<Marks, "hand">) => {
      const writes = intent === undefined ? undefined : intentWrites(view, intent, deck.mint)
      if (writes === undefined) return label(`${named} (refused)`)
      push(what, writes, marks, named)
    }
    const full = doom.childrenOf(view, slide).length >= slideLimit
    const root = pick(roots, choice)
    if (kind === 0 || root === undefined) {
      if (full) return label("place block (slide full)")
      const piece = placedPiece(view, choice)
      return compiled(
        "place block",
        `place ${piece?.name ?? "block"}`,
        piece && { op: "paste", piece, parent: slide },
        {},
      )
    }
    if (kind === 1) {
      const intent = rebuilt(view, root, choice)
      return compiled(
        "data change",
        `data change ${root}`,
        intent,
        intent?.op === "rebuild" ? { redraw: { root, next: intent.next } } : {},
      )
    }
    if (kind === 2) {
      const switched = restyle(view, choice)
      const writes = intentWrites(view, switched, deck.mint)
      if (writes === undefined) return label("style switch (refused)")
      schedule.count("check-restyle-redraws")
      const skipped = skippedBlock(view, switched, writes)
      if (skipped !== undefined) found({ rule: "restyle-redraws", detail: `style switch left ${skipped} as drawn` })
      const hand = writes.filter((write) => write.node === deckNode && write.prop === "theme")
      return push("style switch", writes, { hand, restyle: true })
    }
    const inside = shownLayers(view, root)
    if (kind === 3) {
      const how = Math.floor(choice / 7) % 3
      if (how === 1) {
        const target = pick(
          inside.filter((node) => doom.propOf(node, "text") !== undefined),
          choice,
        )
        const text = doom.propOf(target, "text")
        if (target === undefined || text === undefined) return label("retype (no text)")
        return push("retype", [
          { node: target.id, prop: "text", value: { ...text, chars: `${person.name}${String(choice)}`, spans: [] } },
        ])
      }
      const target = pick(inside, choice)
      if (target === undefined) return label("hand edit (empty block)")
      if (how === 0) return push("recolour", [{ node: target.id, prop: "fills", value: recolour(choice) }])
      return push("hide", [{ node: target.id, prop: "hidden", value: doom.propOf(target, "hidden") !== true }])
    }
    if (kind === 4) {
      if (full) return label("copy block (slide full)")
      if (choice % 2 === 0)
        return push("duplicate", doom.duplicateWrites(view, [root], deck.mint).writes, { copy: root })
      if (person.clipboard === undefined || choice % 4 === 1) person.clipboard = { view, roots: [root] }
      return push("paste", doom.pasteWrites(person.clipboard, view, slide, deck.mint).writes, {
        copy: person.clipboard.roots[0]!,
      })
    }
    const target = pick(
      inside.filter((node) => doom.parentOf(node)?.id === root),
      choice,
    )
    if (target === undefined) return label("detach (empty block)")
    const parent = choice % 2 === 0 ? null : under(slide)
    return push(parent === null ? "detach by delete" : "detach by move", [
      { node: target.id, prop: "parent", value: parent },
    ])
  }

  return { people, open, leave, act, resultText }
}

function agentOperation(target: doom.NodeId, choice: number): Operation {
  const kind = Math.floor(choice / 4) % 4
  if (kind === 3 && target !== frame) return "agent reparent"
  return kind === 0 ? "agent rename" : kind === 1 ? "agent move" : "agent recolour"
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

type Called = { readonly edit: doom.Edit; readonly marks: Marks } | string

type CallBy = Omit<Parameters<typeof doom.intentSession>[1], "placement" | "starts">

const accents = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6"] as const

function called(fold: doom.Doom, intents: readonly doom.Intent[], by: CallBy, look: number): Called {
  const session = doom.intentSession(fold, { ...by, placement: placementRules, starts: startRules })
  let hand: readonly Hand[] = []
  for (const [at, intent] of intents.entries()) {
    const was = session.view()
    const stepped = session.step(intent, false).next()
    if (!stepped.done) return "baked"
    if ("refused" in stepped.value) return `refused ${stepped.value.refused}`
    if (at === look) hand = handsOf(was, stepped.value.changedWrites)
  }
  const finished = session.finish(estimate)
  if ("refused" in finished) return `refused ${finished.refused}`
  return { edit: finished.edit, marks: { hand } }
}

export function agentOf(schedule: Schedule, server: DoomRemote, ledger: Ledger) {
  const runs: string[] = []
  let current: string | undefined
  let made = 0
  let minted = 0
  const mint = () => doom.nodeId(`g:${String((minted += 1))}`)

  function blockCall(fold: doom.Doom, kind: number, choice: number, by: CallBy): Called {
    const roots = blockRoots(fold).filter((root) => isShown(fold, root))
    if (choice % 5 >= 3 && (kind === 2 || holdsSaved(fold) || roots.length === 0)) {
      const step = savedStep(fold, kind, choice, doom.childrenOf(fold, slide).length >= slideLimit)
      const call = typeof step.intents === "string" ? step.intents : called(fold, step.intents, by, -1)
      schedule.note(`  agent ${step.operation}${typeof call === "string" ? ` (${call})` : ""}`)
      if (typeof call !== "string") schedule.count(step.counted)
      return call
    }
    const root = pick(roots, choice)
    if (kind === 2 || root === undefined) {
      if (doom.childrenOf(fold, slide).length >= slideLimit) return "slide full"
      const piece = placedPiece(fold, choice)
      if (piece === undefined) return "no block"
      schedule.note(`  agent place ${piece.name ?? "block"}`)
      schedule.count("op-agent place block")
      return called(fold, [{ op: "paste", piece, parent: slide }], by, -1)
    }
    const rebuild = rebuilt(fold, root, choice)
    if (rebuild?.op !== "rebuild") return "no data change"
    const inside = shownLayers(fold, root)
    const bound = inside.filter((node) => doom.propOf(node, "bound")?.opacity !== undefined)
    const target = pick(bound.length > 0 ? bound : inside, choice)
    if (target === undefined) return "empty block"
    const look: doom.Intent =
      choice % 3 === 0
        ? { op: "update", target: target.id, fill: accents[choice % accents.length]! }
        : { op: "update", target: target.id, opacity: ((choice % 9) + 1) / 10 }
    const first = choice % 2 === 0
    schedule.note(
      `  agent call ${first ? "data change, then" : "look, then data change"} ${root}: ${JSON.stringify(look)}`,
    )
    schedule.count(`op-agent call ${first ? "data then look" : "look then data"}`)
    const call = called(fold, first ? [rebuild, look] : [look, rebuild], by, first ? 1 : 0)
    return typeof call === "string"
      ? call
      : { ...call, marks: { ...call.marks, redraw: { root, next: rebuild.next }, lookFirst: !first } }
  }

  async function act(choice: number, kind: number) {
    schedule.count(`act-${agentActs[kind]!}`)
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
    const run = current
    if (phase === "stop") current = undefined
    const once = `agent-${String((made += 1))}`
    const author = { kind: "agent" as const, id: "aira", run }
    let call: Called | undefined
    if (kind >= 2 && phase !== "stop") {
      call = blockCall(fold, kind, choice, { author, once, mint, ...(phase === "start" ? { phase } : {}) })
      if (typeof call === "string" && phase === "start") {
        schedule.note(`  agent ${run} ${call}`)
        call = undefined
      }
    }
    if (call === undefined) {
      const writes: doom.Write[] =
        phase === "stop" || target === undefined || kind >= 2 ? [] : agentWrites(target, choice, (made += 1))
      if (writes.length > 0 && target !== undefined) schedule.count(`op-${agentOperation(target, choice)}`)
      schedule.note(
        `  agent ${phase ?? "write"} ${run} ${JSON.stringify(writes.map((write) => [write.node, write.prop]))}`,
      )
      const landing = doom.land(fold, writes, {
        author,
        once,
        measure: estimate,
        starts: startRules,
        variables: variablesOf,
        ...(phase === undefined ? {} : { phase }),
      })
      call = doom.isRefusal(landing) ? "refused" : { edit: landing.edit, marks: { hand: handsOf(fold, writes) } }
    }
    if (typeof call === "string") {
      schedule.note(`  agent ${run} ${call}`)
      return schedule.count("agent-refused")
    }
    marked(ledger, call.edit.once, call.marks)
    const answer = await server.edit({ deck: deckName, edit: call.edit })
    if (!answer.ok) schedule.count("agent-refused")
  }
  return { runs, act }
}

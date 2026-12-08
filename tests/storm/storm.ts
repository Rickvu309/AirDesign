import * as doom from "@airdesign/doom"
import { memoryDoomRemote } from "@airdesign/live"
import { deckName, start } from "./deck.js"
import { drawsFrom, type Source } from "./draws.js"
import { agentOf, crowdOf, personKinds, type Person } from "./people.js"
import {
  lostEdits,
  redoSkipsDeletedLayer,
  runUnrestored,
  shownDiff,
  skippedMoves,
  strayChange,
  unrestored,
  type Finding,
  type Made,
} from "./rules.js"
import { scheduleOf } from "./schedule.js"

export const actors = ["a", "b", "agent"] as const

export type Actor = (typeof actors)[number]

export type Options = {
  readonly source: Source
  readonly steps?: number
  readonly actors?: readonly Actor[]
}

export type Outcome = {
  readonly finding?: Finding
  readonly draws: readonly number[]
  readonly trace: readonly string[]
  readonly steps: number
  readonly counts: Readonly<Record<string, number>>
}

export const defaultSteps = 200

const restLimit = 4000

class Stop extends Error {}

export async function storm(options: Options): Promise<Outcome> {
  const draws = drawsFrom(options.source)
  const schedule = scheduleOf(draws)
  const steps = options.steps ?? defaultSteps
  const cast = new Set(options.actors ?? actors)
  const names = (["a", "b"] as const).filter((name) => cast.has(name))
  const server = memoryDoomRemote(start)
  if (!(await server.create({ deck: deckName })).ok) throw new Error("The storm deck could not be created.")
  let step = 0
  let finding: Finding | undefined
  const found = (seen: Omit<Finding, "step">) => {
    finding ??= { ...seen, step }
  }
  const stop = (seen: Omit<Finding, "step">): never => {
    found(seen)
    throw new Stop()
  }
  const crowd = crowdOf(schedule, server, names, found)
  const agent = cast.has("agent") ? agentOf(schedule, server) : undefined
  const thrown = (reason: unknown) =>
    found({ rule: "never-throws", detail: String((reason as Error | undefined)?.stack ?? reason) })
  process.on("unhandledRejection", thrown)

  const living = () => crowd.people.flatMap((person) => person.pages.filter((page) => page.alive))

  function checkStep() {
    for (const page of living()) {
      const deck = page.deck
      if (deck === undefined) continue
      const rev = deck.server().rev
      if (rev < page.lastRev)
        found({
          rule: "copy-never-goes-back",
          detail: `${page.name} rev ${String(page.lastRev)} -> ${String(rev)}`,
        })
      page.lastRev = rev
      try {
        deck.view()
      } catch (error) {
        found({ rule: "view-computes", detail: `${page.name}: ${String(error)}` })
      }
    }
    if (finding !== undefined) throw new Stop()
  }

  async function act() {
    const slots = names.length * personKinds + (agent === undefined ? 0 : 2)
    const slot = schedule.draw(slots)
    const choice = schedule.draw(1000)
    schedule.note(`step ${String(step)} act`)
    const person = crowd.people[Math.floor(slot / personKinds)]
    if (person === undefined) return agent?.act(choice)
    crowd.act(person, slot % personKinds, choice, agent?.runs ?? [])
  }

  async function rest() {
    schedule.hush()
    for (const person of crowd.people) person.online = true
    await schedule.tick()
    for (let each = 0; each < restLimit && schedule.pending() > 0; each += 1) {
      await schedule.deliver(0)
      checkStep()
    }
    if (schedule.pending() > 0)
      stop({
        rule: "settles",
        detail: `${String(schedule.pending())} events still waiting: ${schedule.labels(4).join(", ")}`,
      })
    for (const person of crowd.people)
      if (person.page?.deck === undefined) stop({ rule: "settles", detail: `${person.name} never opened` })
  }

  const deckOf = (person: Person) => person.page!.deck!

  async function serverFold(): Promise<doom.Doom> {
    const opened = await server.open({ deck: deckName })
    if (!opened.ok) throw new Error("The storm deck could not be read.")
    return opened.fold
  }

  async function converged(when: string): Promise<doom.Doom> {
    const fold = await serverFold()
    for (const person of crowd.people) {
      const page = person.page!
      const deck = deckOf(person)
      if (deck.pending().length > 0)
        stop({
          rule: "queues-drain",
          detail: `${when}: ${page.name} still holds ${deck
            .pending()
            .map((edit) => edit.once)
            .join(",")} with status ${deck.status().kind} and ${String(page.held)} long polls held`,
        })
      if (deck.server().rev !== fold.rev)
        stop({
          rule: "copies-converge",
          detail: `${when}: ${page.name} at rev ${String(deck.server().rev)}, the server at ${String(fold.rev)}`,
        })
      const differs = shownDiff(fold, deck.view())
      if (differs !== undefined)
        stop({ rule: "copies-converge", detail: `${when}: ${page.name} differs at ${differs}` })
    }
    return fold
  }

  function nothingLost(fold: doom.Doom) {
    for (const person of crowd.people) {
      const told = new Set(person.pages.flatMap((page) => (page.deck?.notices() ?? []).map((notice) => notice.once)))
      const lost = lostEdits(person.tracked, fold.onces, told)
      if (lost.length > 0)
        stop({
          rule: "edits-kept",
          detail: `${person.name}: ${lost.join(", ")} neither landed nor was told`,
        })
    }
  }

  async function foldBefore(once: string, fold: doom.Doom): Promise<doom.Doom | undefined> {
    const at = fold.onces.get(once)
    if (at === undefined) return undefined
    let before = doom.emptyDoom
    while (before.rev < at - 1) {
      const log = await server.since({ deck: deckName, rev: before.rev })
      if (!log.ok || log.edits.length === 0) return undefined
      for (const raw of log.edits) {
        const read = doom.readLanded(raw, before)
        if (doom.isRefusal(read)) return undefined
        if (read.rev >= at) return before
        const next = doom.applyEdit(before, read)
        if (doom.isRefusal(next)) return undefined
        before = next
      }
    }
    return before
  }

  async function landedOnce(once: string, fold: doom.Doom): Promise<readonly doom.Write[]> {
    const at = fold.onces.get(once)
    const log = at === undefined ? undefined : await server.since({ deck: deckName, rev: at - 1 })
    const landed = log?.ok === true ? (log.edits[0] as doom.Landed | undefined) : undefined
    return landed?.once === once ? landed.writes : []
  }

  async function checkedUndo(person: Person, made: Made | undefined) {
    const before = deckOf(person).view()
    const undone = deckOf(person).undo()
    schedule.note(`-- probe undo -> ${crowd.resultText(undone)}`)
    await rest()
    if (!undone.ok && undone.reason === "refused") {
      const again = deckOf(person).undo()
      schedule.note(`-- probe undo again -> ${crowd.resultText(again)}`)
      await rest()
      if (!again.ok && again.reason === "refused" && again.refused.refused === undone.refused.refused)
        stop({ rule: "undo-drains", detail: `undo refused ${again.refused.refused} twice` })
    }
    if (!undone.ok || made === undefined) return undone
    const after = await serverFold()
    const writes = await landedOnce(made.once, after)
    const landedOn = await foldBefore(made.once, after)
    const fromView = unrestored({ ...made, writes }, before, after)
    const missed =
      fromView === undefined || landedOn === undefined
        ? fromView
        : unrestored({ ...made, before: landedOn, writes }, before, after)
    if (missed !== undefined) stop({ rule: "undo-restores", detail: `undo of ${made.once} left ${missed}` })
    schedule.count("probe-undo-restores")
    return undone
  }

  async function undoProbe(person: Person) {
    const before = deckOf(person).view()
    let top: Made | undefined
    for (const made of person.page!.made.toReversed())
      if ((await landedOnce(made.once, before)).length > 0) {
        top = made
        break
      }
    const undone = await checkedUndo(person, top)
    if (!undone.ok) return
    const redone = deckOf(person).redo()
    schedule.note(`-- probe redo -> ${crowd.resultText(redone)}`)
    await rest()
    if (redone.ok) {
      const undid = await landedOnce(undone.once, deckOf(person).view())
      const differs = shownDiff(before, deckOf(person).view(), skippedMoves(before, undid))
      if (differs !== undefined) stop({ rule: "undo-redo", detail: `differs at ${differs}` })
      return
    }
    if (!redoSkipsDeletedLayer(before, await landedOnce(undone.once, await serverFold())))
      stop({ rule: "undo-redo", detail: `redo after undo answered ${crowd.resultText(redone)}` })
    schedule.count("probe-redo-skips-deleted-layer")
  }

  async function reloadProbe(person: Person) {
    const shown = deckOf(person).view()
    crowd.leave(person, "reload")
    schedule.note(`-- probe reload ${person.name}`)
    await rest()
    const differs = shownDiff(shown, deckOf(person).view())
    if (differs !== undefined) stop({ rule: "reload-keeps", detail: `differs at ${differs}` })
  }

  async function runProbe(person: Person, fold: doom.Doom, runs: readonly string[]) {
    const run = runs.find((name) => fold.runs.get(name)?.undone !== true)
    if (run === undefined || server.run === undefined) return
    const answer = await server.run({ deck: deckName, run })
    const written = new Set<string>()
    if (answer.ok)
      for (const edit of answer.edits as doom.Landed[])
        for (const write of edit.writes) written.add(`${write.node}/${write.prop}`)
    const pending = deckOf(person).undoRun(run)
    schedule.note(`-- probe undo run ${run}`)
    await rest()
    const result = await pending
    schedule.note(`-- probe undo run -> ${crowd.resultText(result)}`)
    if (!result.ok) return
    const after = await converged("after the run's undo")
    const stray = strayChange(fold, after, written)
    if (stray !== undefined) stop({ rule: "run-undo-own", detail: `${run} changed ${stray}` })
    const edits = answer.ok
      ? (answer.edits as doom.RunEdit[]).map((edit, at) => ({
          ...edit,
          replaced: answer.replaced[at] as doom.Replaced[],
        }))
      : []
    const log = await server.since({ deck: deckName, rev: edits[0] === undefined ? fold.rev : edits[0].rev - 1 })
    const missed = runUnrestored(edits, result, log.ok ? (log.edits as doom.Landed[]) : [], fold, after)
    if (missed !== undefined) stop({ rule: "run-undo-restores", detail: `${run}: ${missed}` })
    schedule.count("probe-run-undo-restores")
  }

  try {
    for (const person of crowd.people) crowd.open(person)
    while (step < steps) {
      const index = schedule.draw(schedule.pending() + 1)
      if (index === schedule.pending()) {
        await act()
        await schedule.tick()
      } else await schedule.deliver(index)
      step += 1
      checkStep()
    }
    schedule.note("-- rest")
    await rest()
    let fold = await converged("after the storm")
    nothingLost(fold)
    const first = crowd.people[0]
    const last = crowd.people.at(-1)
    if (first !== undefined) {
      await undoProbe(first)
      fold = await converged("after undo and redo")
    }
    if (last !== undefined) {
      await reloadProbe(last)
      fold = await converged("after a reload")
    }
    if (first !== undefined && agent !== undefined) await runProbe(first, fold, agent.runs)
  } catch (error) {
    if (!(error instanceof Stop)) thrown(error)
  } finally {
    for (const person of crowd.people)
      for (const page of person.pages) {
        page.alive = false
        page.follow.abort()
      }
    await schedule.tick()
    process.off("unhandledRejection", thrown)
    schedule.clear()
  }
  return {
    ...(finding === undefined ? {} : { finding }),
    draws: draws.taken,
    trace: schedule.trace,
    steps: step,
    counts: schedule.counts,
  }
}

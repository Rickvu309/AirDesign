import { landInTurn } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { danglingLink } from "./stray-entries.js"
import { runsDiff } from "./runs-diff.js"
import { type DoomRemote, memoryDoomRemote } from "@airdesign/live"
import { deckName, deckNode, start } from "./deck.js"
import { drawsFrom, type Source } from "./draws.js"
import { agentKinds, blockKinds, plainAgentKinds, plainKinds, valuesAgentKinds, type Mix } from "./operations.js"
import { ledgerOf, type Ledger } from "./ledger.js"
import { agentOf, crowdOf, type Person } from "./people.js"
import {
  handOverwritten,
  lostEdits,
  redoSkipsDeletedLayer,
  runUnrestoredAll,
  shownDiff,
  shownDiffs,
  skippedMoves,
  strayChanges,
  unrestoredAll,
  type Finding,
  type Made,
  type Miss,
} from "./rules.js"
import { checkLanding, foldSide, followsLook, rebound, staleIn, staleOn } from "./landing.js"
import { agentUndoProbe } from "./agent-undo.js"
import { numbersOff } from "./numbers-follow.js"
import { scheduleOf } from "./schedule.js"

export { operations, type Operation } from "./operations.js"

export { rules } from "./rules.js"

export const actors = ["a", "b", "agent"] as const

export type Actor = (typeof actors)[number]

export type Plant = (edit: doom.Edit, fold: doom.Doom, ledger: Ledger) => doom.Edit

export type Options = {
  readonly source: Source
  readonly steps?: number
  readonly actors?: readonly Actor[]
  readonly mix?: Mix
  readonly plant?: Plant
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
  const ledger = ledgerOf()
  const plainMix = options.mix === "plain"
  const personSlots = plainMix ? plainKinds : 2 * plainKinds + blockKinds
  const agentSlots = plainMix ? plainAgentKinds : options.mix === "values" ? valuesAgentKinds : agentKinds
  let step = 0
  let finding: Finding | undefined
  const found = (seen: Omit<Finding, "step">) => {
    finding ??= { ...seen, step }
  }
  const stop = (seen: Omit<Finding, "step">): never => {
    found(seen)
    throw new Stop()
  }
  const server = watched(
    schedule.count,
    memoryDoomRemote(start),
    ledger,
    found,
    options.plant,
    options.mix === "together",
  )
  if (!(await server.create({ deck: deckName })).ok) throw new Error("The storm deck could not be created.")
  const crowd = crowdOf(schedule, server, names, found, ledger)
  const agent = cast.has("agent") ? agentOf(schedule, server, ledger) : undefined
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
    const slots = names.length * personSlots + (agent === undefined ? 0 : agentSlots)
    const slot = schedule.draw(slots)
    const choice = schedule.draw(1000)
    schedule.note(`step ${String(step)} act`)
    const person = crowd.people[Math.floor(slot / personSlots)]
    if (person === undefined) return agent?.act(choice, slot - names.length * personSlots)
    const local = slot % personSlots
    crowd.act(person, local < 2 * plainKinds ? local % plainKinds : local - plainKinds, choice, agent?.runs ?? [])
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
    schedule.count("check-copies-converge")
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
        stop({ rule: "copies-converge", detail: `${when}: ${page.name} differs at ${differs.detail}` })
      const runs = runsDiff(fold, deck.view())
      if (runs !== undefined) stop({ rule: "copies-converge", detail: `${when}: ${page.name} differs at ${runs}` })
    }
    schedule.count("check-links-held")
    const dangling = danglingLink(fold)
    if (dangling !== undefined) stop({ rule: "links-held", detail: `${when}: ${dangling}` })
    return fold
  }

  function nothingLost(fold: doom.Doom) {
    schedule.count("check-edits-kept")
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

  const replayed = new Map<number, { readonly before: doom.Doom; readonly fold: readonly doom.Write[] }>()
  let replayedTo = doom.emptyDoom

  async function landingsOf(revs: ReadonlySet<number>) {
    const last = Math.max(...revs)
    while (replayedTo.rev < last) {
      const log = await server.since({ deck: deckName, rev: replayedTo.rev })
      if (!log.ok || log.edits.length === 0) return undefined
      for (const raw of log.edits) {
        const read = doom.readLanded(raw, replayedTo)
        if (doom.isRefusal(read)) return undefined
        const next = doom.applyEdit(replayedTo, read)
        if (doom.isRefusal(next)) return undefined
        replayed.set(read.rev, { before: replayedTo, fold: foldSide(replayedTo, next, read) })
        replayedTo = next
      }
    }
    const found = new Map([...revs].flatMap((rev) => (replayed.has(rev) ? [[rev, replayed.get(rev)!] as const] : [])))
    return found.size === revs.size ? found : undefined
  }

  async function landingOf(once: string, fold: doom.Doom) {
    const at = fold.onces.get(once)
    const landing = at === undefined ? undefined : (await landingsOf(new Set([at])))?.get(at)
    if (landing === undefined) throw new Error(`The storm could not read the deck around ${once}.`)
    return landing
  }

  const overStale = (miss: Miss, ...folds: doom.Doom[]) => {
    const stale = folds.map((fold) => staleOn(fold, miss.node, miss.field)).find((each) => each !== undefined)
    return stale === undefined ? { field: miss.field } : { kind: "over-stale-binding", field: stale.field }
  }

  function boundHeld(fold: doom.Doom) {
    schedule.count("check-binding-kept")
    const stale = staleIn(fold)
    if (stale !== undefined)
      stop({
        rule: "binding-kept",
        kind: "stale",
        field: stale.field,
        detail: `${stale.node}/${stale.field} is ${JSON.stringify(stale.value)}, ${stale.name} is ${JSON.stringify(stale.wanted)}`,
      })
  }

  function numbersHeld(fold: doom.Doom) {
    schedule.count("check-numbers-follow-data")
    const { off, kind, typed } = numbersOff(fold)
    for (let each = 0; each < typed; each += 1) schedule.count("check-numbers-typed-by-hand")
    if (off !== undefined)
      stop({ rule: "numbers-follow-data", ...(kind === undefined ? {} : { kind }), field: "text", detail: off })
  }

  function handKept(fold: doom.Doom) {
    schedule.count("check-write-kept")
    for (const landing of ledger.landings) {
      const lost = handOverwritten(ledger.hand.get(landing.once) ?? [], landing, ledger.landings, fold)
      if (lost !== undefined) stop({ rule: "write-kept", ...lost })
    }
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
    if (undone.ok) ledger.undos.add(undone.once)
    schedule.note(`-- probe undo -> ${crowd.resultText(undone)}`)
    await rest()
    if (!undone.ok && undone.reason === "refused") {
      const again = deckOf(person).undo()
      if (again.ok) ledger.undos.add(again.once)
      schedule.note(`-- probe undo again -> ${crowd.resultText(again)}`)
      await rest()
      if (!again.ok && again.reason === "refused" && again.refused.refused === undone.refused.refused)
        stop({ rule: "undo-drains", detail: `undo refused ${again.refused.refused} twice` })
    }
    if (!undone.ok || made === undefined) return undone
    const after = await serverFold()
    const writes = await landedOnce(made.once, after)
    const landing = await landingOf(made.once, after)
    for (const missed of unrestoredAll(
      { ...made, before: landing.before, writes: [...writes, ...landing.fold] },
      before,
      after,
    ))
      if (!followsLook(after, missed))
        stop({
          rule: "undo-restores",
          ...rebound(after, missed),
          ...overStale(missed, before, landing.before),
          detail: `undo of ${made.once} left ${missed.detail}`,
        })
    schedule.count("check-undo-restores")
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
    if (redone.ok) ledger.undos.add(redone.once)
    schedule.note(`-- probe redo -> ${crowd.resultText(redone)}`)
    await rest()
    if (redone.ok) {
      schedule.count("check-undo-redo")
      const undid = await landedOnce(undone.once, deckOf(person).view())
      for (const differs of shownDiffs(before, deckOf(person).view(), skippedMoves(before, undid)))
        stop({
          rule: "undo-redo",
          ...overStale(differs, before),
          detail: `differs at ${differs.detail}`,
        })
      return
    }
    if (!redoSkipsDeletedLayer(before, await landedOnce(undone.once, await serverFold())))
      stop({ rule: "undo-redo", detail: `redo after undo answered ${crowd.resultText(redone)}` })
    schedule.count("check-undo-redo-skips-deleted-layer")
  }

  async function reloadProbe(person: Person) {
    const shown = deckOf(person).view()
    crowd.leave(person, "reload")
    schedule.note(`-- probe reload ${person.name}`)
    await rest()
    schedule.count("check-reload-keeps")
    const differs = shownDiff(shown, deckOf(person).view())
    if (differs !== undefined) stop({ rule: "reload-keeps", detail: `differs at ${differs.detail}` })
  }

  async function runProbe(person: Person, fold: doom.Doom, runs: readonly string[]) {
    const run = runs.find((name) => fold.runs.get(name)?.undone !== true)
    if (run === undefined || server.run === undefined) return
    const answer = await server.run({ deck: deckName, run })
    const landed = answer.ok ? (answer.edits as doom.RunEdit[]) : []
    const landings = await landingsOf(new Set(landed.map((edit) => edit.rev)))
    if (landings === undefined) throw new Error(`The storm could not read the deck around ${run}.`)
    const folded = landed.map((edit) => landings.get(edit.rev)!)
    const written = new Set<string>()
    for (const [at, edit] of landed.entries())
      for (const write of [...edit.writes, ...folded[at]!.fold]) written.add(`${write.node}/${write.prop}`)
    const pending = deckOf(person).undoRun(run)
    schedule.note(`-- probe undo run ${run}`)
    await rest()
    const result = await pending
    schedule.note(`-- probe undo run -> ${crowd.resultText(result)}`)
    if (!result.ok) return
    const after = await converged("after the run's undo")
    schedule.count("check-run-undo-own")
    const relooked = [...written].some((each) => each.startsWith(`${deckNode}/values.`))
    const followsLook = (stray: { readonly node: doom.NodeId; readonly field: string }) =>
      relooked &&
      Object.keys(doom.propOf(after.nodes.get(stray.node), "bound") ?? {}).some(
        (field) => field.split(".")[0] === stray.field,
      ) &&
      staleOn(after, stray.node, stray.field) === undefined
    for (const stray of strayChanges(fold, after, written))
      if (!followsLook(stray))
        stop({
          rule: "run-undo-own",
          ...overStale(stray, fold),
          detail: `${run} changed ${stray.detail}`,
        })
    const edits = answer.ok
      ? landed.map((edit, at) => ({
          ...edit,
          replaced: [
            ...(answer.replaced[at] as doom.Replaced[]),
            ...folded[at]!.fold.map(({ node }) => ({
              node,
              key: "bound" as const,
              value: doom.propOf(folded[at]!.before.nodes.get(node), "bound") ?? null,
              rev: folded[at]!.before.revs.get(node)?.get("bound") ?? null,
            })),
          ],
        }))
      : []
    const log = await server.since({ deck: deckName, rev: edits[0] === undefined ? fold.rev : edits[0].rev - 1 })
    for (const missed of runUnrestoredAll(
      edits,
      result,
      log.ok ? (log.edits as doom.Landed[]) : [],
      fold,
      after,
      folded[0]?.before,
    ))
      stop({
        rule: "run-undo-restores",
        ...overStale(missed, fold),
        detail: `${run}: ${missed.detail}`,
      })
    schedule.count("check-run-undo-restores")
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
    handKept(fold)
    boundHeld(fold)
    numbersHeld(fold)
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
    if (agent !== undefined) {
      const missed = await agentUndoProbe(server, ledger, schedule.note)
      schedule.count("check-run-undo-look")
      if (missed !== undefined) stop(missed)
      await rest()
      await converged("after the agent's undo")
    }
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

function watched(
  count: (name: string) => void,
  server: DoomRemote,
  ledger: Ledger,
  found: (seen: Omit<Finding, "step">) => void,
  plant: Plant | undefined,
  together: boolean,
): DoomRemote {
  return {
    ...server,
    edit: together
      ? ({ deck, edit, next = [] }) => {
          if (next.length > 0) count("list-sent")
          return landInTurn(edit, next, (one) => land({ deck, edit: one as doom.Edit }))
        }
      : land,
  }

  function land(sent: { readonly deck: string; readonly edit: doom.Edit }) {
    const before = server.open({ deck: sent.deck })
    const planted =
      plant === undefined
        ? undefined
        : before.then((was) => (was.ok ? { ...sent, edit: plant(sent.edit, was.fold, ledger) } : sent))
    const answer = planted === undefined ? server.edit(sent) : planted.then((body) => server.edit(body))
    const after =
      planted === undefined ? server.open({ deck: sent.deck }) : answer.then(() => server.open({ deck: sent.deck }))
    const body = planted ?? Promise.resolve(sent)
    return Promise.all([before, answer, after, body]).then(([was, landed, now, edited]) => {
      if (landed.ok && was.ok && now.ok && now.fold.rev > was.fold.rev)
        checkLanding(count, ledger, edited.edit, now.fold.rev, was.fold, now.fold, found)
      return landed.ok ? { ok: landed.ok, deck: landed.deck, rev: landed.rev } : landed
    })
  }
}

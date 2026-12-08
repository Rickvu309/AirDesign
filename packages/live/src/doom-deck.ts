import { runUndoStays, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { startRules, variablesOf } from "@airdesign/taste"
import {
  acceptedWithoutRow,
  appliedOn,
  followedEdit,
  detachedAgain,
  dropped,
  landed,
  ownedAt,
  queueEditOn,
  readGap,
  sendable,
  settled,
  queueProjection,
  type Queued,
} from "./doom-queue.js"
import type { DoomRemote } from "./doom-remote.js"
import type {
  DeckRole,
  DoomDeck,
  DoomOptions,
  Notice,
  Refused,
  Sent,
  Synced,
  Turned,
  TurnedRun,
} from "./doom-deck-types.js"
import { catchDoom, foldCaught, followDoom } from "./doom-follow.js"
import { healWrites, restyled, restyling } from "./doom-heal.js"
import { offline, reachOf } from "./doom-reach.js"
import { watchNewer } from "./doom-newer.js"
import { dropNotices, setAsideBy } from "./doom-set-aside.js"
import { forgetSteps, heldBySteps, keepRecentSteps, recordStep, relaySteps, type Step } from "./doom-steps.js"
import { statusOf, type DeckStatus } from "./doom-status.js"
import { keepDoom, type DoomStorage } from "./doom-storage.js"
import { openAsk } from "./open-ask.js"
import { runInLog } from "./run-log.js"
import { watchedRunsOf } from "./watched-runs.js"
import {
  catchingUpResolves,
  type Laid,
  onStanding,
  pressedOn,
  landedOnHeld,
  relayDue,
  relayLanded,
  remember,
  type Pressed,
} from "./turn-replay.js"

export type { DoomDeck } from "./doom-deck-types.js"

const estimate = doom.measureWith({})

export function connected(
  wire: DoomRemote,
  deck: DeckId,
  first: doom.Doom,
  firstQueue: readonly Queued[],
  storage: DoomStorage,
  options: DoomOptions,
  firstRole: DeckRole | undefined,
): DoomDeck {
  const measure = () => options.measure?.() ?? estimate
  const clock = options.now ?? Date.now
  const undoReach = () => clock() - doom.limits.undoDays * 86_400_000
  const nextOnce = (options.once ?? crypto.randomUUID).bind(crypto)
  const client = options.client ?? nextOnce().replaceAll("-", "").slice(0, 10)
  const author: doom.Author = { kind: "person", id: client }
  let counter = 0
  let server = first
  let queue: readonly Queued[] = firstQueue
  let undoSteps: Step[] = []
  let redoSteps: Step[] = []
  const turned = new Map<string, Pressed>()
  const relaid = new Set<string>()
  let notices: readonly Notice[] = []
  const lostBlockEdits = (edit: doom.Edit) => edit.writes.some((write) => (write.rebuildDrop?.length ?? 0) > 0)
  let rebuildNotice = firstQueue.findLast(({ edit }) => lostBlockEdits(edit))?.edit.once ?? null
  const link = reachOf()
  let kept = true
  let shownStatus: DeckStatus = { kind: "saved" }
  const watched = watchedRunsOf(clock)
  const projection = queueProjection()
  let running: Promise<Synced> | undefined
  let wanted = false
  const listeners = new Set<() => void>()
  let role = firstRole
  let lost = 0
  let asked = 0
  let applied = 0
  const edits = () => role === "owner" || role === "can-edit"
  let newer = false
  let healDue = false
  let healTries = 0
  const remote = watchNewer(wire, () => {
    if (newer) return
    newer = true
    tell()
  })

  const view = () => projection.read(server, queue).view

  const mint = () => doom.nodeId(`${client}:${(counter += 1)}`)

  const tell = () => {
    for (const listener of listeners) listener()
  }

  const { save, written, leave: leaveStorage } = keepDoom(storage, keep)
  let gone = false

  async function leave() {
    gone = true
    return leaveStorage()
  }

  function keep(now: boolean) {
    if (kept === now) return
    kept = now
    tell()
  }

  function forget(gone: readonly string[]) {
    undoSteps = forgetSteps(undoSteps, gone)
    redoSteps = forgetSteps(redoSteps, gone)
  }

  function drop(once: string, refusal: Omit<Notice, "once">) {
    const before = queue
    const result = dropped(queue, once)
    if (result.gone.length === 0) return
    const gone = new Set(result.gone)
    queue = detachedAgain(
      server,
      result.queue,
      before.filter((each) => gone.has(each.edit.once)),
    )
    forget(result.gone)
    notices = [...notices, ...dropNotices(before, result.gone, once, refusal)]
  }

  queue = settled(server, queue)

  function adopt(next: doom.Doom) {
    server = next
    queue = settled(server, queue)
    void save({ fold: server, queue })
    tell()
  }

  async function resync(extra: readonly string[] = []): Promise<boolean> {
    const asked = server
    const held = [...extra, ...heldBySteps([...undoSteps, ...redoSteps])]
    const answer = await remote.open({ deck, ...openAsk(queue, { fold: server, after: first.rev, extra: held }) })
    if (!answer.ok) return false
    if (server !== asked && answer.fold.rev < server.rev) return true
    watched.clear()
    if (restyled(server, answer.fold)) [healDue, healTries] = [true, 0]
    adopt(answer.fold)
    if (healDue) void sync()
    return true
  }

  function apply(edits: readonly unknown[]): boolean {
    let droppedAt = rebuildNotice
    const laid: Laid = new Map()
    const next = foldCaught(server, edits, (run, edit, before) => {
      watched.watch(run, edit, before)
      if (lostBlockEdits(edit)) droppedAt = edit.once
      laid.set(edit.once, { before, writes: edit.writes })
      if (restyling(before, edit)) [healDue, healTries] = [true, 0]
    })
    if (next === undefined) {
      ;[undoSteps, redoSteps] = relayLanded(turned, landedOnHeld(server, edits), undoSteps, redoSteps)
      return false
    }
    rebuildNotice = droppedAt
    ;[undoSteps, redoSteps] = relayLanded(turned, laid, undoSteps, redoSteps)
    if (next !== server) adopt(next)
    if (healDue) void sync()
    return true
  }

  async function heal(): Promise<Synced | undefined> {
    healDue = false
    const fold = server
    const writes = edits() ? healWrites(fold) : []
    if (writes.length === 0) return undefined
    const edit: doom.Edit = { once: nextOnce(), author, writes, readBase: fold.rev }
    let answer
    try {
      answer = await remote.edit({ deck, edit })
    } catch (error) {
      healDue = true
      return link.thrown(edit.once, error)
    }
    if (answer.ok) return (await reach(answer.rev).catch(() => false)) ? undefined : offline
    healTries += 1
    if (healTries < 3) {
      healDue = true
      await catchUp().catch(() => undefined)
    }
    return undefined
  }

  function learn(next: DeckRole | undefined) {
    if (next === undefined || next === role) return
    role = next
    void save({ role: next })
    tell()
  }

  const since: DoomRemote["since"] = async (body, signal) => {
    const sent = (asked += 1)
    const answer = await remote.since(body, signal)
    if (answer.ok && sent > applied) {
      applied = sent
      learn(answer.role)
    }
    return answer
  }

  function demote() {
    const dropped = queue.map((each) => each.edit.once)
    queue = []
    forget(dropped)
    undoSteps = []
    redoSteps = []
    role = "can-view"
    if (dropped.length > 0) lost += 1
    void save({ fold: server, queue, role })
    tell()
  }

  const catchUp = () => catchDoom({ deck, since: (body) => since(body), revision: () => server.rev, apply, resync })

  async function reach(rev: number): Promise<boolean> {
    while (server.rev < rev) {
      const before = server.rev
      if (!(await catchUp()).ok || server.rev === before) return server.rev >= rev
    }
    return true
  }

  const ownedRevs = (onces: Iterable<string>) => ownedAt(view(), onces)

  let reworked = 0

  async function standOnly(once: string): Promise<boolean | "again"> {
    const fold = server
    const pending = queue
    const slices = reworked < 3 ? options.slices : { ...options.slices, now: () => 0 }
    const kept = await onStanding(fold, pending, turned, once, measure(), slices)
    if (gone) return true
    if (server !== fold || queue !== pending) {
      reworked += 1
      relaid.delete(once)
      return "again"
    }
    reworked = 0
    if (kept === undefined) return false
    queue = kept.queue
    forget(kept.gone)
    for (const [name, { refused, node, prop }] of kept.refused)
      notices = [
        ...notices,
        { once: name, refused, ...(node === undefined ? {} : { node }), ...(prop === undefined ? {} : { prop }) },
      ]
    const changed = new Set([...kept.gone, ...kept.steps.keys()])
    for (const each of queue) {
      const because = each.afterRead?.find((name) => changed.has(name))
      if (because !== undefined) drop(each.edit.once, { refused: "stale", because })
    }
    if (queue === kept.queue) projection.adopt(fold, queue, kept.view, kept.provisional)
    undoSteps = relaySteps(undoSteps, kept.steps)
    redoSteps = relaySteps(redoSteps, kept.steps)
    for (const [name, pressed] of kept.pressed) turned.set(name, pressed)
    return true
  }

  function reached() {
    if (link.reached()) tell()
  }

  async function drain(): Promise<Synced> {
    for (;;) {
      if (newer) return { ok: false, reason: "blocked", refusal: "newer" }
      const head = queue[0]
      if (head === undefined && healDue) {
        const healed = await heal()
        if (healed !== undefined) return healed
        continue
      }
      if (head === undefined) return { ok: true }
      const once = head.edit.once
      const built = readGap(server, head) ?? head.after.find((name) => name !== null)
      if (built !== undefined && built !== null) {
        if (!(await catchUp().catch(() => ({ ok: false }))).ok) return offline
        reached()
        if (queue[0] === head) {
          drop(once, { refused: "stale", because: built })
          await save({ queue })
          tell()
        }
        continue
      }
      const stood = relayDue(turned, relaid, once) && (await standOnly(once))
      if (stood === "again") continue
      if (stood && queue[0] !== head) {
        await save({ queue })
        continue
      }
      let answer
      try {
        answer = await remote.edit({ deck, edit: sendable(head) })
      } catch (error) {
        return link.thrown(once, error)
      }
      if (answer.ok || answer.refusal === "edit" || answer.refusal === "size" || answer.refusal === "field") reached()
      if (answer.ok) {
        if (!(await reach(answer.rev).catch(() => false))) return offline
        if (acceptedWithoutRow(head.edit, answer.rev)) queue = landed(queue, once, server.rev)
        if (queue.some((each) => each.edit.once === once) && !(await resync().catch(() => false))) return offline
        await save({ queue })
        tell()
        continue
      }
      const { refusal } = answer
      const pressed = turned.get(once)
      if (
        refusal === "edit" &&
        head.edit.readBase === undefined &&
        catchingUpResolves(answer.refused) &&
        pressed !== undefined
      ) {
        if (!(await catchUp().catch(() => ({ ok: false }))).ok) return offline
        if (queue[0] !== head || (await standOnly(once))) {
          if (gone) return { ok: false, reason: "blocked", refusal: "deck" }
          await save({ queue })
          tell()
          continue
        }
      }
      const aside = setAsideBy(answer)
      if (aside !== undefined) drop(once, aside)
      else if (refusal === "stale" || refusal === "server") return link.failed(once, refusal, true)
      else if (refusal === "owner") {
        const access = await since({ deck, rev: server.rev }).catch(() => undefined)
        if (access?.ok === false && (access.refusal === "owner" || access.refusal === "deck")) {
          queue = []
          await leave()
          tell()
          return { ok: false, reason: "blocked", refusal: "deck" }
        }
        demote()
        return { ok: true }
      } else return { ok: false, reason: "blocked", refusal }
      await save({ queue })
      tell()
      await catchUp().catch(() => undefined)
    }
  }

  function sync(): Promise<Synced> {
    wanted = true
    if (running !== undefined) return running
    const run = (async (): Promise<Synced> => {
      let result: Synced = { ok: true }
      try {
        while (wanted) {
          wanted = false
          result = await drain()
          link.synced(result)
          if (!result.ok && !wanted) break
        }
      } finally {
        running = undefined
        if (link.retrying()) following.wake()
        tell()
      }
      return result
    })()
    running = run
    return run
  }

  function enqueue(
    before: doom.Doom,
    edit: doom.Edit,
    trial: (made: Queued) => doom.Doom | doom.Refusal,
    follows?: string,
  ): (Sent & { readonly before: doom.Doom; readonly writes: readonly doom.Write[] }) | Refused {
    const made = queueEditOn(server, before, projection.read(server, queue).provisional, edit)
    if (doom.isRefusal(made)) return { ok: false, refused: made }
    const after = trial(made)
    if (doom.isRefusal(after)) return { ok: false, refused: after }
    queue = [
      ...queue,
      {
        ...made,
        ...(follows === undefined ? {} : { follows }),
      },
    ]
    projection.append(server, queue, after, edit.once)
    if (lostBlockEdits(edit)) rebuildNotice = edit.once
    const saved = save({ queue })
    tell()
    void sync()
    return { ok: true, once: edit.once, saved, before, writes: edit.writes }
  }

  function followName(named: readonly doom.Write[], by: doom.Author, follows: string) {
    const before = view()
    const edit: doom.Edit = { once: nextOnce(), author: by, writes: named }
    return enqueue(before, edit, (made) => appliedOn(before, followedEdit(before, made)), follows)
  }

  function turn(from: Step[], to: Step[]): Turned {
    keepRecentSteps(undoSteps, undoReach())
    keepRecentSteps(redoSteps, undoReach())
    const step = from.at(-1)
    const last = step?.onces.at(-1)
    if (step === undefined || last === undefined) return { ok: false, reason: "nothing" }
    const now = view()
    const at = now.onces.get(last)
    if (at === undefined) {
      from.pop()
      return { ok: false, reason: "nothing" }
    }
    const guarded = step.guarded === true
    const undoable = { step: { once: last, author, writes: step.writes, rev: at }, before: step.before }
    const undone = doom.undo(now, undoable, {
      author,
      once: nextOnce(),
      measure: measure(),
      owned: ownedRevs([...turned.keys(), ...step.onces]),
      variables: variablesOf,
      ...(step.run === undefined ? {} : { runUndo: { run: step.run, undone: to === redoSteps } }),
      ...(guarded ? { readBase: now.rev } : {}),
    })
    if (doom.isRefusal(undone)) return { ok: false, reason: "refused", refused: undone }
    if (undone.edit.writes.length === 0) {
      from.pop()
      return { ok: false, reason: "nothing" }
    }
    const pushed = enqueue(now, undone.edit, () => undone.after)
    if (!pushed.ok) return { ok: false, reason: "refused", refused: pushed.refused }
    from.pop()
    to.push({
      onces: [pushed.once],
      before: now,
      writes: pushed.writes,
      ...(step.run === undefined ? {} : { run: step.run }),
      ...(guarded ? { guarded: true } : {}),
      made: clock(),
    })
    remember(turned, pushed.once, pressedOn(server, now, pushed.writes, step.onces, undoable))
    return { ok: true, once: pushed.once, saved: pushed.saved }
  }

  async function undoRun(run: string): Promise<TurnedRun> {
    let edits
    let started
    try {
      if (!(await catchUp()).ok) return offline
      const seen = watched.get(run)
      const recent = seen !== undefined && seen.seen >= undoReach() ? seen : undefined
      started = recent?.started
      edits = recent?.edits ?? (await runInLog(remote, deck, view, run, resync))
    } catch {
      return offline
    }
    if (edits === "size" || edits === "expired") return { ok: false, reason: edits }
    if (edits === undefined || edits.length === 0 || view().runs.get(run)?.undone === true)
      return { ok: false, reason: "nothing" }
    const now = view()
    const undoable = { run: edits, started }
    const undone = doom.undo(now, undoable, {
      author,
      once: nextOnce(),
      measure: measure(),
      owned: ownedRevs(turned.keys()),
      runUndo: { run, undone: true },
      variables: variablesOf,
    })
    if (doom.isRefusal(undone)) return { ok: false, reason: "refused", refused: undone }
    const stays = runUndoStays(edits, undone)
    if (undone.edit.writes.length === 0)
      return [...stays.kept, ...stays.left, ...stays.waiting].length === 0
        ? { ok: false, reason: "nothing" }
        : { ok: false, reason: "left", ...stays }
    const pushed = enqueue(now, undone.edit, () => undone.after)
    if (!pushed.ok) return { ok: false, reason: "refused", refused: pushed.refused }
    redoSteps.push({
      onces: [pushed.once],
      before: now,
      writes: pushed.writes,
      run,
      made: clock(),
    })
    remember(turned, pushed.once, pressedOn(server, now, pushed.writes, [], undoable))
    return { ok: true, once: pushed.once, saved: pushed.saved, ...stays }
  }

  function push(asked: readonly doom.Write[], pushing?: Parameters<DoomDeck["push"]>[1]): ReturnType<DoomDeck["push"]> {
    if (!edits()) return { ok: true, unchanged: true }
    const now = view()
    const read = pushing?.read ?? (asked.some((write) => write.rebuildDrop !== undefined) ? now : undefined)
    if (read !== undefined && read !== now) return { ok: false, refused: { refused: "stale" } }
    const by = pushing?.author ?? author
    const landing = doom.land(now, asked, {
      author: by,
      once: nextOnce(),
      measure: measure(),
      starts: startRules,
      variables: variablesOf,
      ...(read === undefined ? {} : { readBase: read.rev }),
      ...(pushing?.seen === undefined ? {} : { seen: pushing.seen }),
    })
    if (doom.isRefusal(landing)) return { ok: false, refused: landing }
    if (landing.edit.writes.length === 0) return { ok: true, unchanged: true }
    const fromTitle = read === undefined && landing.named.some((write) => write.prop === "name")
    const named = fromTitle ? landing.named : []
    const own = { ...landing.edit, writes: landing.edit.writes.filter((write) => !named.includes(write)) }
    const pushed = enqueue(
      now,
      own,
      fromTitle ? (made) => appliedOn(now, followedEdit(now, made)) : () => landing.after,
    )
    if (!pushed.ok) return pushed
    const follow = named.length === 0 ? undefined : followName(named, by, pushed.once)
    const writes = follow?.ok === true ? [...pushed.writes, ...follow.writes] : pushed.writes
    const onces = follow?.ok === true ? [pushed.once, follow.once] : [pushed.once]
    const sent = { ok: true, once: pushed.once, saved: pushed.saved } as const
    if (writes.length === 0) return sent
    recordStep(
      undoSteps,
      {
        onces,
        before: pushed.before,
        writes,
        ...(pushing?.step === undefined ? {} : { key: pushing.step }),
        ...(read === undefined ? {} : { guarded: true }),
        made: clock(),
      },
      read === undefined && redoSteps.length === 0,
    )
    redoSteps = []
    return sent
  }

  const following = followDoom({
    deck,
    remote: { ...remote, since },
    revision: () => server.rev,
    leave,
    resync,
    apply,
    tell,
    pause: options.pause,
    role: () => role,
    send: () => {
      if (queue.length > 0 && !link.halted()) void sync()
    },
    failing: link.failing,
  })

  return {
    deck,
    view,
    server: () => server,
    newer: () => newer,
    saved: async () => {
      await written()
      return kept
    },
    pending: () => queue.map((each) => each.edit),
    notices: () => notices,
    rebuildNotice: () => rebuildNotice,
    clearNotices() {
      notices = []
      tell()
    },
    status: () =>
      (shownStatus = statusOf({ unsent: queue.length, reach: link.link(), kept, aside: notices }, shownStatus)),
    mint,
    push,
    role: () => role,
    lost: () => lost,
    undo: () => (edits() ? turn(undoSteps, redoSteps) : { ok: false, reason: "nothing" }),
    redo: () => (edits() ? turn(redoSteps, undoSteps) : { ok: false, reason: "nothing" }),
    undoRun: (run) => (edits() ? undoRun(run) : Promise.resolve({ ok: false, reason: "nothing" })),
    sync,
    catchUp,
    ...following.shown,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

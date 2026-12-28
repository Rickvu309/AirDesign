import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"
import { type CameFrom, cameFrom, writersOf } from "./came-from.js"
import { type KeptPress, queueEditOn, releaseBases, releasedBases, shownAfter, type Queued } from "./doom-queue.js"
import { relaySteps, type Step } from "./doom-steps.js"

const setAside: ReadonlySet<doom.Refusal["refused"]> = new Set(["shape", "limit", "person", "run-fenced", "last-slide"])

const nestedTooDeep = ({ refused, prop }: Pick<doom.Refusal, "refused" | "prop">): boolean =>
  refused === "limit" && prop === "parent"

export const catchingUpResolves = (answer: Pick<doom.Refusal, "refused" | "prop">): boolean =>
  !setAside.has(answer.refused) || nestedTooDeep(answer)

type Turn = Exclude<doom.Undoable, { readonly pressed: doom.Pressed }>
export type Pressed = Omit<doom.Pressed, "writes"> & {
  readonly owned: readonly string[]
  readonly block?: Turn
  readonly turn?: Turn
  readonly from?: CameFrom
  readonly landedOn?: doom.Doom
  readonly restored?: true
  readonly logged?: true
}

export const pressedOn = (
  server: doom.Doom,
  now: doom.Doom,
  writes: readonly doom.Write[],
  owned: readonly string[] = [],
  turn?: Turn,
  from?: CameFrom,
): Pressed => ({
  since: server.rev,
  measuredIn: new Map(writes.map(({ node }) => [node, doom.parentOf(now.nodes.get(node))?.id ?? null])),
  lines: new Map(
    writes.flatMap(({ node, prop }) =>
      prop === "geometry" ? [[node, doom.propOf(now.nodes.get(node), "geometry")]] : [],
    ),
  ),
  owned,
  ...(from === undefined ? {} : { from }),
  ...(turn !== undefined && writes.some((write) => write.blockUndo === "discard") ? { block: turn } : {}),
  ...(turn !== undefined && "step" in turn ? { turn } : {}),
})

export function pressesOver(turned: ReadonlyMap<string, Pressed>, author: doom.Author) {
  const hands = new Set<string>()
  const on = (server: doom.Doom, now: doom.Doom, writes: readonly doom.Write[], owned: readonly string[], turn: Turn) =>
    pressedOn(server, now, writes, owned, turn, cameFrom(now, writes, turn, turned, hands))
  const hand = (edit: doom.Edit) => {
    if (edit.runUndo === undefined && doom.sameValue(edit.author, author)) hands.add(edit.once)
  }
  return { hand, on }
}

export type PressesOver = ReturnType<typeof pressesOver>

export const keptPress = ({ since, owned, measuredIn, lines }: Pressed): KeptPress => ({
  since,
  owned,
  measuredIn: [...measuredIn],
  lines: [...lines],
})

export function pressFrom(kept: KeptPress, opened: doom.Doom, queue: readonly Queued[]): Pressed | undefined {
  if (kept.owned.length === 0) return undefined
  const pressed = {
    since: kept.since,
    owned: kept.owned,
    measuredIn: new Map(kept.measuredIn),
    lines: new Map(kept.lines),
    restored: true as const,
  }
  const steps = kept.owned.map((once) => queue.find(({ edit }) => edit.once === once)?.edit)
  const first = steps[0]
  if (first === undefined || steps.some((step) => step === undefined)) return pressed
  const writes = steps.flatMap((step) => step?.writes ?? [])
  return { ...pressed, turn: { step: { ...first, writes, rev: doom.rev(0) }, before: opened } }
}

const blockTurn = (edit: doom.Edit) => edit.writes.some((write) => write.blockUndo === "discard")

export const turnedFrom = (opened: doom.Doom, queue: readonly Queued[]): Map<string, Pressed> =>
  new Map(
    queue.flatMap(({ edit, pressed }) => {
      const press = pressed === undefined || blockTurn(edit) ? undefined : pressFrom(pressed, opened, queue)
      return press === undefined ? [] : [[edit.once, press]]
    }),
  )

export const pressedRow = (pressed: Pressed | undefined) =>
  pressed === undefined ? {} : { pressed: keptPress(pressed) }

export type Laid = Map<string, { readonly before: doom.Doom; readonly writes: readonly doom.Write[] }>

const nodeOf = (write: unknown): unknown =>
  typeof write === "object" && write !== null ? (write as { readonly node?: unknown }).node : undefined

function heldWrites(raw: unknown, fold: doom.Doom): unknown {
  if (typeof raw !== "object" || raw === null) return raw
  const { writes } = raw as { readonly writes?: unknown }
  if (!Array.isArray(writes)) return raw
  const made = new Set(writes.filter((write) => (write as { readonly prop?: unknown }).prop === "type").map(nodeOf))
  const held = (write: unknown) => made.has(nodeOf(write)) || fold.nodes.has(nodeOf(write) as doom.NodeId)
  return { ...raw, writes: writes.filter(held) }
}

export function landedOnHeld(first: doom.Doom, edits: readonly unknown[]): Laid {
  const laid: Laid = new Map()
  let next = first
  for (const raw of edits) {
    const read = doom.readLanded(heldWrites(raw, next), next)
    if (doom.isRefusal(read) || read.rev > next.rev + 1) break
    if (read.rev <= next.rev) continue
    const after = doom.applyEdit(next, read)
    if (doom.isRefusal(after)) break
    laid.set(read.once, { before: next, writes: read.writes })
    next = after
  }
  return laid
}

export const firstTurned = (pressed: Pressed): string | undefined =>
  pressed.owned[0] ?? (pressed.turn !== undefined && "step" in pressed.turn ? pressed.turn.step.once : undefined)

export function relayLanded(
  turned: Map<string, Pressed>,
  laid: Laid,
  undo: Step[],
  redo: Step[],
): readonly [Step[], Step[]] {
  if (laid.size === 0) return [undo, redo]
  for (const [name, pressed] of turned) {
    const first = firstTurned(pressed)
    const step =
      pressed.turn !== undefined && "step" in pressed.turn && first !== undefined ? laid.get(first) : undefined
    if (step !== undefined) turned.set(name, { ...pressed, landedOn: step.before })
  }
  return [relaySteps(undo, laid), relaySteps(redo, laid)]
}

export function relayDue(turned: ReadonlyMap<string, Pressed>, relaid: Set<string>, once: string): boolean {
  if (turned.get(once)?.landedOn === undefined || relaid.has(once)) return false
  relaid.add(once)
  return true
}

export function remember<T>(turned: Map<string, T>, once: string, pressed: T) {
  turned.set(once, pressed)
  const oldest = turned.keys().next().value
  if (turned.size > 500 && oldest !== undefined) turned.delete(oldest)
}

export type Replayed = {
  readonly queue: readonly Queued[]
  readonly view: doom.Doom
  readonly provisional: Map<doom.Rev, string>
  readonly gone: readonly string[]
  readonly steps: ReadonlyMap<string, { readonly before: doom.Doom; readonly writes: readonly doom.Write[] }>
  readonly pressed: ReadonlyMap<string, Pressed>
  readonly refused: ReadonlyMap<string, doom.Refusal>
}

const sliceMilliseconds = 8

function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

export type Slices = { readonly now?: () => number; readonly nextTask?: () => Promise<void> }

export async function onStanding(
  server: doom.Doom,
  queue: readonly Queued[],
  turned: ReadonlyMap<string, Pressed>,
  once: string,
  measure: doom.Measure,
  { now = performance.now, nextTask: yieldTask = nextTask }: Slices = {},
  redraw?: doom.UndoBy["redraw"],
): Promise<Replayed | undefined> {
  const redrawn = redraw === undefined ? {} : { redraw }
  const head = queue[0]
  const pressed = turned.get(once)
  if (head === undefined || pressed === undefined) return undefined
  if (pressed.restored === true && pressed.landedOn === undefined) return undefined
  const mine = new Set<doom.Rev>()
  for (const name of turned.keys()) {
    const rev = server.onces.get(name)
    if (rev !== undefined) mine.add(rev)
  }
  const headOwned = new Set(mine)
  for (const name of pressed.owned) {
    const rev = server.onces.get(name)
    if (rev !== undefined) headOwned.add(rev)
  }
  const relaid = pressed.landedOn === undefined ? undefined : pressed.turn
  const block = pressed.block ?? (relaid === undefined ? undefined : { ...relaid, before: pressed.landedOn! })
  const at = block !== undefined && "step" in block ? server.onces.get(block.step.once) : undefined
  const turn =
    at !== undefined && block !== undefined && "step" in block ? { ...block, step: { ...block.step, rev: at } } : block
  const fenced = head.edit.readBase === undefined ? {} : { readBase: server.rev }
  const rebuilt = doom.undo(server, turn ?? { pressed: { ...pressed, writes: head.edit.writes } }, {
    ...head.edit,
    ...fenced,
    measure,
    owned: headOwned,
    ...(turn !== undefined && "run" in turn ? { writers: writersOf(server, turn.run, turned) } : {}),
    variables: variablesOf,
    ...redrawn,
  })
  if (
    !doom.isRefusal(rebuilt) &&
    doom.sameValue(rebuilt.edit.writes, head.edit.writes) &&
    head.edit.readBase === rebuilt.edit.readBase
  )
    return undefined

  const refused = new Map<string, doom.Refusal>()
  const landing = (name: string, undone: doom.Undoing | doom.Refusal): readonly doom.Write[] => {
    if (!doom.isRefusal(undone)) return undone.edit.writes
    refused.set(name, undone)
    return []
  }
  const kept = landing(head.edit.once, rebuilt)
  const next: Queued[] = []
  const gone: string[] = []
  const steps = new Map<string, { before: doom.Doom; writes: readonly doom.Write[] }>()
  const again = new Map<string, Pressed>()
  const released = new Map<string, ReturnType<typeof releasedBases>>()
  const prefix = new Map<string, { before: doom.Doom; edit: doom.Edit }>()
  const provisional = new Map<doom.Rev, string>()
  let view = server
  const clock = now.bind(performance)
  let deadline = clock() + sliceMilliseconds

  for (const original of queue) {
    if (clock() >= deadline) {
      await yieldTask()
      deadline = clock() + sliceMilliseconds
    }
    const each = releaseBases(original, released)
    const name = each.edit.once
    const over = turned.get(name)
    const inverted = over?.owned.at(-1)
    let made: Queued | undefined = each
    if (each === head) {
      made =
        kept.length === 0
          ? undefined
          : {
              ...head,
              edit: { ...head.edit, writes: kept, ...fenced },
              after: kept.map(() => null),
              ...(head.edit.readBase === undefined ? {} : { afterRead: [] }),
            }
    } else if (
      each.edit.readBase === undefined &&
      over !== undefined &&
      inverted !== undefined &&
      over.owned.some((name) => released.has(name))
    ) {
      const prior = prefix.get(inverted)
      const rev = view.onces.get(inverted)
      if (prior === undefined || rev === undefined) made = undefined
      else {
        const extra: doom.Rev[] = []
        for (const own of over.owned) {
          const at = view.onces.get(own)
          if (at === undefined || mine.has(at)) continue
          mine.add(at)
          extra.push(at)
        }
        const step = { step: { ...prior.edit, author: each.edit.author, rev }, before: prior.before }
        const undone = doom.undo(view, step, {
          ...each.edit,
          measure,
          owned: mine,
          variables: variablesOf,
          ...redrawn,
        })
        for (const at of extra) mine.delete(at)
        const writes = landing(name, undone)
        const built = writes.length === 0 ? undefined : queueEditOn(server, view, provisional, { ...each.edit, writes })
        const press = pressedOn(server, view, writes, over.owned, step, over.from)
        made = built === undefined || doom.isRefusal(built) ? undefined : { ...built, pressed: keptPress(press) }
        if (made !== undefined) again.set(name, press)
      }
    }

    if (made !== each) released.set(name, releasedBases(each, made?.edit.writes ?? []))
    if (made === undefined) {
      gone.push(name)
      continue
    }
    if (made !== each) steps.set(name, { before: view, writes: made.edit.writes })
    next.push(made)
    prefix.set(name, { before: view, edit: made.edit })
    const folded = shownAfter(view, made, (name) => turned.has(name) || again.has(name))
    if (folded !== view) {
      provisional.set(folded.rev, name)
      if (turned.has(name)) mine.add(folded.rev)
      view = folded
    }
  }
  return { queue: next, view, provisional, gone, steps, pressed: again, refused }
}

export const refusedNotices = (refused: ReadonlyMap<string, doom.Refusal>) =>
  [...refused].map(([once, { refused: why, node, prop }]) => ({
    once,
    refused: why,
    ...(node === undefined ? {} : { node }),
    ...(prop === undefined ? {} : { prop }),
  }))

export function readStale(queue: readonly Queued[], kept: Replayed): readonly (readonly [string, string])[] {
  const changed = new Set([...kept.gone, ...kept.steps.keys()])
  return queue.flatMap((each) => {
    const because = each.afterRead?.find((name) => changed.has(name))
    return because === undefined ? [] : [[each.edit.once, because] as const]
  })
}

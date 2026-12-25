import { nextEditsLimit, type NextEdit } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

export type KeptPress = {
  readonly since: doom.Rev
  readonly owned: readonly string[]
  readonly measuredIn: readonly (readonly [doom.NodeId, doom.NodeId | null])[]
  readonly lines: readonly (readonly [doom.NodeId, unknown])[]
}

export type Queued = {
  readonly edit: doom.Edit
  readonly after: readonly (string | null)[]
  readonly follows?: string
  readonly afterRead?: readonly string[]
  readonly pressed?: KeptPress
}

export function readGap(fold: doom.Doom, { edit, afterRead }: Queued): string | undefined {
  if (edit.readBase === undefined || afterRead === undefined) return undefined
  const base = edit.readBase - afterRead.length
  return afterRead.find((once, index) => fold.onces.get(once) !== base + index + 1)
}

type Reworks = (once: string) => boolean

const reworksNone: Reworks = () => false

export function shown(
  server: doom.Doom,
  queue: readonly Queued[],
  provisional?: Map<doom.Rev, string>,
  steps?: doom.Doom[],
  reworks: Reworks = reworksNone,
): doom.Doom {
  let view = server
  for (const each of queue) {
    const next = shownAfter(view, each, reworks)
    if (next !== view) provisional?.set(next.rev, each.edit.once)
    steps?.push(next)
    view = next
  }
  return view
}

function sameEntries<K, V>(one: ReadonlyMap<K, V>, two: ReadonlyMap<K, V>, same: (one: V, two: V) => boolean): boolean {
  if (one === two) return true
  if (one.size !== two.size) return false
  for (const [key, value] of one) {
    const other = two.get(key)
    if (other !== value && (other === undefined || !same(value, other))) return false
  }
  return true
}

const differ = () => false

export function sameFold(one: doom.Doom, two: doom.Doom): boolean {
  return (
    one === two ||
    (one.rev === two.rev &&
      sameEntries(one.onces, two.onces, differ) &&
      sameEntries(one.nodes, two.nodes, doom.sameValue) &&
      sameEntries(one.children, two.children, doom.sameValue) &&
      sameEntries(one.revs, two.revs, (mine, theirs) => sameEntries(mine, theirs, differ)) &&
      (one.runs === two.runs || doom.sameValue(doom.runsToJson(one.runs), doom.runsToJson(two.runs))))
  )
}

export function followedEdit(view: doom.Doom, each: Queued): doom.Edit {
  if (!each.after.some((once) => once !== null)) return each.edit
  const writes = each.edit.writes.map((write, index) => {
    if (write.base !== undefined) return write
    const once = each.after[index]
    if (once == null) return write
    const base = view.onces.get(once)
    return base === undefined ? write : { ...write, base }
  })
  return { ...each.edit, writes }
}

export function shownAfter(view: doom.Doom, each: Queued, reworks: Reworks = reworksNone): doom.Doom {
  if (readGap(view, each) !== undefined) return view
  const next = appliedOn(view, followedEdit(view, each), reworks(each.edit.once))
  return doom.isRefusal(next) ? view : next
}

export function queueProjection(reworks: Reworks = reworksNone) {
  type Projection = {
    readonly server: doom.Doom
    readonly queue: readonly Queued[]
    readonly view: doom.Doom
    readonly provisional: Map<doom.Rev, string>
    readonly steps?: doom.Doom[]
  }
  let memo: Projection | undefined

  function advanced(was: Projection, server: doom.Doom, queue: readonly Queued[]): Projection | undefined {
    const { steps } = was
    if (steps === undefined) return undefined
    const landedCount = was.queue.length - queue.length
    if (landedCount < 1) return undefined
    if (was.queue.slice(0, landedCount).some((each) => !server.onces.has(each.edit.once))) return undefined
    if (queue.some((each, index) => each.edit.once !== was.queue[landedCount + index]!.edit.once)) return undefined
    if (!sameFold(steps[landedCount - 1]!, server)) return undefined
    const provisional = new Map([...was.provisional].filter(([rev]) => rev > server.rev))
    return { server, queue, view: was.view, provisional, steps: steps.slice(landedCount) }
  }

  return {
    read(server: doom.Doom, queue: readonly Queued[]): Projection {
      if (memo?.server !== server || memo.queue !== queue) {
        const kept = memo === undefined ? undefined : advanced(memo, server, queue)
        if (kept !== undefined) memo = kept
        else {
          const provisional = new Map<doom.Rev, string>()
          const steps: doom.Doom[] = []
          memo = { server, queue, view: shown(server, queue, provisional, steps, reworks), provisional, steps }
        }
      }
      return memo
    },
    adopt(server: doom.Doom, queue: readonly Queued[], view: doom.Doom, provisional: Map<doom.Rev, string>) {
      memo = { server, queue, view, provisional }
    },
    append(server: doom.Doom, queue: readonly Queued[], view: doom.Doom, once: string) {
      if (memo === undefined) return
      const { provisional, steps } = memo
      if (view !== memo.view) provisional.set(view.rev, once)
      steps?.push(view)
      memo = { server, queue, view, provisional, ...(steps === undefined ? {} : { steps }) }
    },
  }
}

const compareAndSet = (key: doom.WriteKey): boolean =>
  Object.hasOwn(doom.props, key) && doom.props[key as doom.PropName].conflict === "base"

const ownValue = (view: doom.Doom, write: doom.Write): doom.Write => {
  if (write.base === undefined || !compareAndSet(write.prop)) return write
  const now = view.revs.get(write.node)?.get(write.prop)
  return now === undefined ? write : { ...write, base: now }
}

export function appliedOn(view: doom.Doom, edit: doom.Edit, reworked = false): doom.Doom | doom.Refusal {
  const shown = reworked
    ? doom.onTop(view, edit)
    : { ...edit, writes: edit.writes.map((write) => ownValue(view, write)) }
  return doom.applyEdit(view, { ...shown, rev: doom.rev(view.rev + 1) })
}

function withoutBase({ base: _base, ...write }: doom.Write): doom.Write {
  return write
}

export function queueEdit(server: doom.Doom, queue: readonly Queued[], edit: doom.Edit): Queued | doom.Refusal {
  const provisional = new Map<doom.Rev, string>()
  return queueEditOn(server, shown(server, queue, provisional), provisional, edit)
}

export function queueEditOn(
  server: doom.Doom,
  view: doom.Doom,
  provisional: ReadonlyMap<doom.Rev, string>,
  edit: doom.Edit,
): Queued | doom.Refusal {
  if (edit.readBase !== undefined && edit.readBase !== view.rev) return { refused: "stale" }
  const after: (string | null)[] = []
  const writes: doom.Write[] = []
  for (const write of edit.writes) {
    const held = view.revs.get(write.node)?.get(write.prop)
    const asRead = held === undefined ? undefined : { ...write, base: held }
    const block = asRead === undefined ? undefined : doom.blockRead(view, asRead, server.rev)
    const read =
      block !== undefined && block !== asRead
        ? block.base
        : (write.base ?? (compareAndSet(write.prop) ? held : undefined))
    if (read === undefined) {
      after.push(null)
      writes.push(withoutBase(write))
    } else if (read <= server.rev) {
      after.push(null)
      writes.push({ ...write, base: read })
    } else {
      const once = provisional.get(read)
      if (once === undefined) return { refused: "stale", node: write.node, prop: write.prop }
      after.push(once)
      writes.push(withoutBase(write))
    }
  }
  return {
    edit: { ...edit, writes },
    after,
    ...(edit.readBase === undefined ? {} : { afterRead: [...provisional.values()] }),
  }
}

export function acceptedWithoutRow(edit: doom.Edit, rev: number): boolean {
  return edit.readBase === rev && edit.writes.length === 0 && edit.phase === undefined && edit.runUndo === undefined
}

export function sendable(queued: Queued): doom.Edit {
  if (queued.after.some((once) => once !== null)) throw new Error("a base still names a queued edit")
  return queued.edit
}

const nextBytes = 60_000

export function nextAfter(queue: readonly Queued[], reworks: Reworks): readonly NextEdit<doom.Edit>[] {
  const named = new Set<string | null>([null])
  const together: NextEdit<doom.Edit>[] = []
  let bytes = 0
  for (const { edit, after, pressed } of queue) {
    if (edit.readBase !== undefined || pressed !== undefined || reworks(edit.once)) break
    if (together.length > nextEditsLimit || !after.every((once) => named.has(once))) break
    bytes += doom.bytesOf(JSON.stringify(edit))
    if (bytes > nextBytes) break
    named.add(edit.once)
    together.push({ edit, after })
  }
  return together.slice(1)
}

export function landed(queue: readonly Queued[], once: string, rev: doom.Rev): Queued[] {
  const rest: Queued[] = []
  for (const each of queue) {
    if (each.edit.once === once) continue
    if (!each.after.includes(once)) {
      rest.push(each)
      continue
    }
    rest.push({
      ...each,
      edit: {
        ...each.edit,
        writes: each.edit.writes.map((write, index) => (each.after[index] === once ? { ...write, base: rev } : write)),
      },
      after: each.after.map((name) => (name === once ? null : name)),
    })
  }
  return rest
}

export function settled(server: doom.Doom, queue: readonly Queued[]): readonly Queued[] {
  const names = new Set(queue.flatMap((each) => [each.edit.once, ...each.after]))
  let pending = queue
  for (const once of names) {
    if (once === null) continue
    const at = server.onces.get(once)
    if (at !== undefined) pending = landed(pending, once, at)
  }
  return pending
}

const writeKey = ({ node, prop }: doom.Write) => `${node}/${prop}`

export function healedUnder(queue: readonly Queued[], heal: doom.Edit, rev: number): readonly Queued[] {
  const read = new Map(heal.writes.map((write) => [writeKey(write), write.base]))
  const onHeal = (write: doom.Write, after: string | null) =>
    after === null && write.base !== undefined && read.get(writeKey(write)) === write.base
  return queue.map((each) =>
    each.edit.writes.some((write, index) => onHeal(write, each.after[index]!))
      ? {
          ...each,
          edit: {
            ...each.edit,
            writes: each.edit.writes.map((write, index) =>
              onHeal(write, each.after[index]!) ? { ...write, base: doom.rev(rev) } : write,
            ),
          },
        }
      : each,
  )
}

type WriteBase = { readonly base?: doom.Rev; readonly after: string | null }
type Released = ReadonlyMap<string, WriteBase | null>

export function releasedBases(was: Queued, keep: readonly doom.Write[]): Released {
  const bases = new Map<string, WriteBase | null>()
  const wrote = new Map<string, unknown>()
  for (const [index, write] of was.edit.writes.entries()) {
    const key = writeKey(write)
    wrote.set(key, write.value)
    if (!bases.has(key))
      bases.set(key, { after: was.after[index] ?? null, ...(write.base === undefined ? {} : { base: write.base }) })
  }
  for (const write of keep) {
    const key = writeKey(write)
    if (!wrote.has(key) || doom.sameValue(wrote.get(key), write.value)) bases.set(key, null)
  }
  return bases
}

export function releaseBases(queued: Queued, released: ReadonlyMap<string, Released>): Queued {
  let writes: doom.Write[] | undefined
  let after: (string | null)[] | undefined
  for (const [index, name] of queued.after.entries()) {
    if (name === null) continue
    const bases = released.get(name)
    if (bases === undefined) continue
    const write = queued.edit.writes[index]!
    const found = bases.get(writeKey(write))
    if (found === null) continue
    writes ??= [...queued.edit.writes]
    after ??= [...queued.after]
    writes[index] = found?.base === undefined ? withoutBase(write) : { ...write, base: found.base }
    after[index] = found?.after ?? null
  }
  return writes === undefined || after === undefined ? queued : { ...queued, edit: { ...queued.edit, writes }, after }
}

export function dropped(
  queue: readonly Queued[],
  once: string,
): { readonly queue: readonly Queued[]; readonly gone: readonly string[] } {
  if (!queue.some((each) => each.edit.once === once)) return { queue, gone: [] }
  const gone = new Set([once])
  for (const each of queue)
    if (
      each.after.some((name) => name !== null && gone.has(name)) ||
      each.afterRead?.some((name) => gone.has(name)) === true ||
      (each.follows !== undefined && gone.has(each.follows))
    )
      gone.add(each.edit.once)
  return {
    queue: queue.filter((each) => !gone.has(each.edit.once)),
    gone: queue.filter((each) => gone.has(each.edit.once)).map((each) => each.edit.once),
  }
}

export function ownedAt(view: doom.Doom, onces: Iterable<string>): Set<doom.Rev> {
  const owned = new Set<doom.Rev>()
  for (const once of onces) {
    const at = view.onces.get(once)
    if (at !== undefined) owned.add(at)
  }
  return owned
}

export function relinksOverOthers(
  queue: readonly Queued[],
  caught: ReadonlyMap<string, { readonly writes: readonly doom.Write[] }>,
): readonly Queued[] {
  const own = new Set(queue.map(({ edit }) => edit.once))
  const changed = new Set<doom.NodeId>()
  for (const [once, { writes }] of caught)
    if (!own.has(once)) for (const write of writes) if (write.prop === "origin") changed.add(write.node)
  if (changed.size === 0) return queue
  const released = new Map<string, Released>()
  return queue.map((was) => {
    const each = releaseBases(was, released)
    if (each.pressed === undefined) return each
    const keep = each.edit.writes.map(
      (write) => write.prop !== "origin" || write.value === null || !changed.has(write.node),
    )
    if (keep.every(Boolean)) return each
    const writes = each.edit.writes.filter((_, index) => keep[index])
    released.set(each.edit.once, releasedBases(each, writes))
    return { ...each, edit: { ...each.edit, writes }, after: each.after.filter((_, index) => keep[index]) }
  })
}

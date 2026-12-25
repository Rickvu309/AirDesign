import type { Intent, IntentRefusal } from "./intent-read.js"
import { compileIntent, nameOf } from "./intent-compile.js"
import type { Reading } from "./intent-draft.js"
import type { Measure } from "../layout/index.js"
import type { PlacementRules } from "./placement-rules.js"
import type { StartRules } from "./start-rules.js"
import type { NodeId } from "../model/index.js"
import { rev } from "../model/index.js"
import { kindOf } from "../model/index.js"
import { applyStep, countsOf } from "../history/index.js"
import { changingWrites } from "../model/index.js"
import { type Refit, landCompiled, refitOver, settledStep } from "../history/index.js"
import { measureWith } from "../layout/index.js"
import { isRefusal } from "../model/index.js"
import type { Author, Edit, Doom, Write } from "../model/index.js"
import { onTop } from "../history/index.js"

export type AddedNode = { readonly id: NodeId; readonly change: number; readonly kind: string }
export type IntentEdit = {
  readonly edit: Edit
  readonly asked: readonly Write[]
  readonly after: Doom
  readonly added: readonly AddedNode[]
  readonly droppedEdits: readonly NodeId[]
}
type EditBy = {
  readonly author: Author
  readonly once: string
  readonly mint: () => NodeId
  readonly placement: PlacementRules
  readonly starts: StartRules
  readonly phase?: "start"
  readonly read?: Doom
  readonly boxes?: Reading["boxes"]
  readonly pictures?: Reading["pictures"]
  readonly measure?: Measure
  readonly refit?: Refit
}

const asksOfLayers = (intent: Intent): boolean => intent.op !== "variables" && intent.op !== "define"

export type Bake = { readonly fold: Doom; readonly frame: NodeId }

const estimate = measureWith({})

export function compileIntents(doom: Doom, intents: readonly Intent[], by: EditBy): IntentEdit | IntentRefusal {
  const compiled = intentSteps(doom, intents, by, false).next()
  if (!compiled.done) throw new Error("unexpected bake")
  return compiled.value
}

export type IntentStep = {
  readonly view: Doom
  readonly added: readonly NodeId[]
  readonly changedWrites: readonly Write[]
}

export type IntentSession = {
  readonly view: () => Doom
  readonly step: (
    intent: Intent,
    pauseForBake?: boolean,
    measure?: Measure,
  ) => Generator<Bake, IntentStep | IntentRefusal, Measure>
  readonly finish: (measure?: Measure) => IntentEdit | IntentRefusal
  readonly mark: () => () => void
}

export function intentSession(doom: Doom, by: EditBy): IntentSession {
  const reading: Reading = {
    read: by.read ?? doom,
    ...(by.boxes === undefined ? {} : { boxes: by.boxes }),
    ...(by.pictures === undefined ? {} : { pictures: by.pictures }),
    ...(by.measure === undefined ? {} : { measure: by.measure }),
  }
  const intents: Intent[] = []
  const writes: Write[] = []
  const asked: Write[] = []
  const ends: number[] = []
  let view = doom
  let emptied = 0
  function* step(
    intent: Intent,
    pauseForBake = true,
    measure?: Measure,
  ): Generator<Bake, IntentStep | IntentRefusal, Measure> {
    const at = intents.length
    const stepReading = measure === undefined ? reading : { ...reading, measure }
    let frame: NodeId | undefined
    const beforeBake: Reading = pauseForBake
      ? {
          ...stepReading,
          bake: (target) => {
            frame = target
            return []
          },
        }
      : stepReading
    let compiled = compileIntent(view, intent, by.mint, by.placement, by.starts, beforeBake)
    if (frame !== undefined && !("refused" in compiled)) {
      const baked = yield { fold: view, frame }
      compiled = compileIntent(view, intent, by.mint, by.placement, by.starts, { ...stepReading, measure: baked })
    }
    if ("refused" in compiled) return { ...compiled, at }
    const stepped = (asked: readonly Write[]) => {
      const settled = settledStep(view, asked)
      const next = applyStep(view, {
        ...onTop(view, {
          once: `${by.once}#${at}`,
          author: by.author,
          writes: settled,
          ...(by.phase !== undefined && at === 0 ? { phase: by.phase } : {}),
        }),
        rev: rev(view.rev + 1),
      })
      return { settled, next }
    }
    const plain = stepped(compiled)
    const refitted = by.refit === undefined || isRefusal(plain.next) ? [] : by.refit(view, plain.settled, plain.next)
    if (isRefusal(refitted)) return { ...refitted, change: nameOf(intent), at }
    const { settled, next } = refitted.length === 0 ? plain : stepped(refitOver(view, compiled, refitted))
    if (isRefusal(next)) return { ...next, change: nameOf(intent), at }
    if (countsOf(next).slides === 0 && countsOf(view).slides > 0) emptied = at
    const before = view
    view = next
    intents.push(intent)
    writes.push(...settled)
    asked.push(...compiled.filter(({ node }) => asksOfLayers(intent) || before.nodes.get(node)?.type === "deck"))
    ends.push(writes.length)
    const added = compiled.flatMap((write) =>
      write.prop === "type" && !before.nodes.has(write.node) ? [write.node] : [],
    )
    const filled = intent.op === "insert" && added.length === 0 ? compiled[0]?.node : undefined
    const own = settled
    return {
      view,
      added: filled === undefined ? [...new Set(added)] : [filled],
      get changedWrites() {
        return changingWrites(before, own)
      },
    }
  }
  function finish(measure: Measure = by.measure ?? estimate): IntentEdit | IntentRefusal {
    if (intents.length === 0)
      return {
        refused: "shape",
        change: "changes",
        field: "changes",
        fault: "missing",
        expect: { code: "batch" },
      }
    const landing = landCompiled(doom, writes, {
      author: by.author,
      once: by.once,
      measure,
      starts: by.starts,
      variables: by.placement.variables,
      ...(by.phase === undefined ? {} : { phase: by.phase }),
    })
    if (isRefusal(landing) && landing.refused === "last-slide")
      return { ...landing, change: nameOf(intents[emptied] as Intent), at: emptied }
    if (isRefusal(landing)) {
      const refused = changingWrites(doom, writes).find(
        (write) => write.node === landing.node && (landing.prop === undefined || write.prop === landing.prop),
      )
      const index = refused === undefined ? -1 : writes.indexOf(refused)
      const at = Math.max(
        0,
        ends.findIndex((end) => end > index),
      )
      return { ...landing, change: nameOf(intents[at] as Intent), at }
    }
    const { edit, after: landed } = landing
    const all = [...writes, ...landing.named]
    const made = all.flatMap((write, index): AddedNode[] => {
      const node = landed.nodes.get(write.node)
      if (write.prop !== "type" || doom.nodes.has(write.node) || node === undefined) return []
      return [{ id: write.node, change: ends.findIndex((end) => end > index), kind: kindOf(node) }]
    })
    const filled = intents.flatMap((intent, at): AddedNode[] => {
      const own = all.slice(ends[at - 1] ?? 0, ends[at])
      const first = own[0]
      const node = first === undefined ? undefined : landed.nodes.get(first.node)
      if (intent.op !== "insert" || node === undefined || own.some((write) => write.prop === "type")) return []
      return [{ id: node.id, change: at, kind: kindOf(node) }]
    })
    const added = [...made, ...filled].sort((one, two) => one.change - two.change)
    return { edit, asked, after: landed, added, droppedEdits: droppedEditsOf(writes) }
  }
  function mark(): () => void {
    const held = { view, emptied }
    const lists = [intents, writes, asked, ends].map((list) => ({ list, length: list.length }))
    return () => {
      ;({ view, emptied } = held)
      for (const { list, length } of lists) list.length = length
    }
  }
  return { view: () => view, step, finish, mark }
}

const droppedEditsOf = (writes: readonly Write[]): readonly NodeId[] => [
  ...new Set(writes.flatMap((write) => write.rebuildDrop ?? [])),
]

export type IntentWrites = {
  readonly writes: readonly Write[]
  readonly after: Doom
  readonly droppedEdits: readonly NodeId[]
}
type WritesBy = Pick<EditBy, "mint" | "placement" | "starts" | "boxes" | "pictures" | "measure">

const compiler: Author = { kind: "person", id: "intent" }

export function intentWrites(doom: Doom, intents: readonly Intent[], by: WritesBy): IntentWrites | IntentRefusal {
  const reading: Reading = {
    read: doom,
    ...(by.boxes === undefined ? {} : { boxes: by.boxes }),
    ...(by.pictures === undefined ? {} : { pictures: by.pictures }),
    ...(by.measure === undefined ? {} : { measure: by.measure }),
  }
  const writes: Write[] = []
  let after = doom
  for (const [at, intent] of intents.entries()) {
    const compiled = compileIntent(after, intent, by.mint, by.placement, by.starts, reading)
    if ("refused" in compiled) return { ...compiled, at }
    const settled = settledStep(after, compiled)
    const next = applyStep(after, {
      ...onTop(after, { once: `intent#${at}`, author: compiler, writes: settled }),
      rev: rev(after.rev + 1),
    })
    if (isRefusal(next)) return { ...next, change: nameOf(intent), at }
    writes.push(...settled)
    after = next
  }
  return { writes, after, droppedEdits: droppedEditsOf(writes) }
}

function* intentSteps(
  doom: Doom,
  intents: readonly Intent[],
  by: EditBy,
  pauseForBake = true,
): Generator<Bake, IntentEdit | IntentRefusal, Measure> {
  const session = intentSession(doom, by)
  for (const intent of intents) {
    const stepped = yield* session.step(intent, pauseForBake)
    if ("refused" in stepped) return stepped
  }
  return session.finish()
}

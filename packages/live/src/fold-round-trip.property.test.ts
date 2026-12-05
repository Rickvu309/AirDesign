import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { expect, it } from "vitest"
import { appliedOn, queueProjection, sameFold, type Queued } from "./doom-queue.js"

const person: doom.Author = { kind: "person", id: "tab" }
const id = doom.nodeId
const [deckNode, row, slide] = [id("s:1"), id("s:2"), id("s:3")] as const
const frames = [id("s:4"), id("s:5")] as const
const shapes = [id("s:6"), id("s:7"), id("s:8")] as const
const layers = [...frames, ...shapes] as const
const parents = [slide, ...frames] as const
const at = (parent: doom.NodeId, key: doom.OrderKey | null = null) => ({ id: parent, at: orderKeyBetween(key, null) })

const start = doom.applyEdit(doom.emptyDoom, {
  once: "start",
  author: person,
  rev: doom.rev(1),
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    ...frames.flatMap((frame) => [
      { node: frame, prop: "type", value: "frame" } as const,
      { node: frame, prop: "parent", value: at(slide) } as const,
    ]),
    ...shapes.flatMap((shape) => [
      { node: shape, prop: "type", value: "shape" } as const,
      { node: shape, prop: "parent", value: at(frames[0]) } as const,
    ]),
  ],
}) as doom.Doom

type Step =
  | { readonly kind: "move"; readonly layer: number; readonly parent: number; readonly last: boolean }
  | { readonly kind: "delete"; readonly layer: number }
  | { readonly kind: "name"; readonly layer: number; readonly name: string }

const step: fc.Arbitrary<Step> = fc.oneof(
  fc.record({
    kind: fc.constant("move" as const),
    layer: fc.nat(layers.length - 1),
    parent: fc.nat(parents.length - 1),
    last: fc.boolean(),
  }),
  fc.record({ kind: fc.constant("delete" as const), layer: fc.nat(layers.length - 1) }),
  fc.record({ kind: fc.constant("name" as const), layer: fc.nat(layers.length - 1), name: fc.constantFrom("a", "b") }),
)

function editOf(fold: doom.Doom, each: Step, once: string): doom.Edit {
  const node = layers[each.layer]!
  if (each.kind === "name") return { once, author: person, writes: [{ node, prop: "name", value: each.name }] }
  if (each.kind === "delete") return { once, author: person, writes: [{ node, prop: "parent", value: null }] }
  const parent = parents[each.parent]!
  const last = doom.childrenOf(fold, parent).at(-1)
  const key = each.last && last !== undefined ? (doom.propOf(last, "parent")?.at ?? null) : null
  return { once, author: person, writes: [{ node, prop: "parent", value: at(parent, key) }] }
}

function folds(steps: readonly Step[]): { landed: doom.Doom[]; queue: Queued[] } {
  const landed: doom.Doom[] = [start]
  const queue: Queued[] = []
  steps.forEach((each, index) => {
    const fold = landed.at(-1)!
    const edit = editOf(fold, each, `e${index}`)
    const next = appliedOn(fold, edit)
    if (doom.isRefusal(next)) return
    landed.push(next)
    queue.push({ edit, after: edit.writes.map(() => null) })
  })
  return { landed, queue }
}

const roundTrip = (fold: doom.Doom) => doom.readFold(JSON.parse(JSON.stringify(doom.foldToJson(fold))))

it("reads back every fold it writes as the same fold, and the queue view keeps its cache across the trip", () => {
  fc.assert(
    fc.property(fc.array(step, { minLength: 1, maxLength: 12 }), fc.nat(12), (steps, split) => {
      const { landed, queue } = folds(steps)
      for (const fold of landed) expect(sameFold(roundTrip(fold)!, fold)).toBe(true)
      if (queue.length === 0) return
      const sent = Math.min(split, queue.length - 1)
      const projection = queueProjection()
      const before = projection.read(landed[sent]!, queue.slice(sent))
      const answered = roundTrip(landed[sent + 1]!)!
      expect(projection.read(answered, queue.slice(sent + 1)).view).toBe(before.view)
    }),
    { numRuns: 200 },
  )
})

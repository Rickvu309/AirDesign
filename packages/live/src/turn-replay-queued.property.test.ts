import type * as doom from "@airdesign/doom"
import fc from "fast-check"
import { expect, it } from "vitest"
import { at, card, frame, offline, online, parentOf, placed, title, words, type Key } from "./testing/offline-tabs.js"

const frameBox = { x: 100, y: 100, w: 600, h: 400, rotation: 0, flipH: false, flipV: false }
const intoFrame: readonly doom.Write[] = [{ node: frame, prop: "box", value: frameBox }]
const drag: readonly doom.Write[] = [
  { node: card, prop: "parent", value: at(frame) },
  { node: card, prop: "box", value: { ...placed(50), y: 20 } },
]
const nudge = (x: number): readonly doom.Write[] => [{ node: card, prop: "box", value: { ...placed(x), y: 20 } }]
const typed: readonly doom.Write[] = [{ node: title, prop: "text", value: words("Mine") }]

const theirs: readonly (readonly doom.Write[])[] = [
  [{ node: card, prop: "box", value: { ...placed(300), y: 300 } }],
  [{ node: title, prop: "text", value: words("Theirs") }],
  [],
]

const spot = (view: doom.Doom) => {
  const node = view.nodes.get(card) as { box: { x: number; y: number } }
  const text = (view.nodes.get(title) as { text?: { chars: string } } | undefined)?.text?.chars
  return [parentOf(view, card), node.box.x, node.box.y, text]
}

const presses = (steps: number) =>
  fc.array(fc.boolean(), { minLength: 1, maxLength: 4 }).map((picks) => {
    const keys: Key[] = []
    let undone = 0
    for (const undo of picks) {
      if ((undo || undone === 0) && undone < steps) {
        keys.push("undo")
        undone += 1
      } else if (undone > 0) {
        keys.push("redo")
        undone -= 1
      }
    }
    return keys
  })

it("ends where the same presses made online end, for any presses queued offline while another tab writes", async () => {
  const steps = fc
    .subarray([nudge(80), typed, nudge(140)], { maxLength: 2 })
    .map((extra) => [intoFrame, drag, ...extra])
  await fc.assert(
    fc.asyncProperty(
      steps.chain((made) => fc.tuple(fc.constant(made), presses(made.length), fc.constantFrom(...theirs))),
      async ([made, keys, written]) => {
        const later = made.slice(2).flat()
        fc.pre(!written.some((theirs) => later.some((own) => own.node === theirs.node && own.prop === theirs.prop)))
        const mine = await offline(made, keys, written)
        const there = await online(made, keys, written)
        expect(mine.notices()).toEqual([])
        expect(spot(mine.server())).toEqual(spot(there.server()))
        expect(spot(mine.view())).toEqual(spot(mine.server()))
      },
    ),
    { numRuns: 40 },
  )
})

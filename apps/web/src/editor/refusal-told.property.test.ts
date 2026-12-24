import fc from "fast-check"
import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { expect, it, vi } from "vitest"
import { refusalCopy, refusalFileCopy } from "@/copy/editor-copy"
import { slideListCopy } from "@/copy/slide-list-copy"
import { deleteSlides } from "./deck-session/index"

vi.mock("@/components/ui/toast", () => ({ toast: { refusal: () => undefined } }))

const { toldDeck } = await import("./deck-session/index")

const id = doom.nodeId
const [deckNode, row, first, second, holder, inner] = ["p:1", "p:2", "p:3", "p:4", "p:5", "p:6"].map(id) as [
  doom.NodeId,
  doom.NodeId,
  doom.NodeId,
  doom.NodeId,
  doom.NodeId,
  doom.NodeId,
]
const place = (x: number) => ({ x, y: 0, w: 40, h: 20, rotation: 0, flipH: false, flipV: false })
let key: doom.OrderKey | null = null
const at = (parent: doom.NodeId) => {
  key = doom.orderKeyBetween(key, null)
  return { id: parent, at: key }
}
const shapes = 2_600
const shapeIds = Array.from({ length: shapes }, (_, layer) => id(`p:${layer + 10}`))

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    ...[first, second].flatMap((slide): doom.Write[] => [
      { node: slide, prop: "type", value: "slide" },
      { node: slide, prop: "parent", value: at(row) },
    ]),
    { node: holder, prop: "type", value: "frame" },
    { node: holder, prop: "parent", value: at(first) },
    { node: holder, prop: "box", value: place(0) },
    { node: inner, prop: "type", value: "frame" },
    { node: inner, prop: "parent", value: at(holder) },
    { node: inner, prop: "box", value: place(0) },
    ...shapeIds.flatMap((layer, index): doom.Write[] => [
      { node: layer, prop: "type", value: "shape" },
      { node: layer, prop: "parent", value: at(inner) },
      { node: layer, prop: "box", value: place(index % 100) },
    ]),
  ],
}

type Step =
  | { readonly kind: "move"; readonly layer: number; readonly x: number }
  | { readonly kind: "overflow" | "cycle" | "last-slide" | "stale" | "undo" | "redo" }

const step: fc.Arbitrary<Step> = fc.oneof(
  {
    weight: 4,
    arbitrary: fc.record({ kind: fc.constant("move" as const), layer: fc.nat(shapes - 1), x: fc.nat(900) }),
  },
  fc.constantFrom<Step>(
    { kind: "overflow" },
    { kind: "cycle" },
    { kind: "last-slide" },
    { kind: "stale" },
    { kind: "undo" },
    { kind: "redo" },
  ),
)

const expected: Partial<Record<Step["kind"], string>> = {
  overflow: refusalFileCopy.deck.layerLimit(doom.limits.elements),
  cycle: refusalCopy.cycle,
  "last-slide": slideListCopy.deck.lastSlide,
  stale: refusalFileCopy.deck.stale,
}

let minted = 0
const mint = () => id(`m:${String((minted += 1))}`)

async function opened(tell: (text: string) => void) {
  const remote = memoryDoomRemote(start)
  const deck = crypto.randomUUID()
  const made = await createDoomDeck(remote, deck, { storage: memoryStorage(), pause: () => Promise.resolve() })
  if (!made.ok) throw new Error(JSON.stringify(made))
  return toldDeck(made.deck, tell)
}

it("tells every refused edit once, with its reason, and still lands every later edit", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 12 }), async (steps) => {
      const told: string[] = []
      const client = await opened((text) => told.push(text))
      const want: string[] = []
      for (const each of steps) {
        const view = client.view()
        const before = told.length
        if (each.kind === "undo" || each.kind === "redo") {
          const turned = each.kind === "undo" ? client.undo() : client.redo()
          expect(told.length - before).toBe(!turned.ok && turned.reason === "refused" ? 1 : 0)
          want.push(...told.slice(before))
          continue
        }
        const writes: readonly doom.Write[] =
          each.kind === "move"
            ? [{ node: shapeIds[each.layer]!, prop: "box", value: place(each.x) }]
            : each.kind === "overflow"
              ? doom.duplicateWrites(view, [holder], mint).writes
              : each.kind === "cycle"
                ? [{ node: holder, prop: "parent", value: at(inner) }]
                : each.kind === "last-slide"
                  ? deleteSlides(view, [first, second])
                  : [{ node: holder, prop: "box", value: place(7) }]
        const pushed = client.push(writes, each.kind === "stale" ? { read: { ...view } } : {})
        expect(pushed.ok).toBe(each.kind === "move")
        if (each.kind !== "move") {
          expect(client.view()).toBe(view)
          want.push(expected[each.kind]!)
        }
        expect(told).toEqual(want)
      }
      const last = client.push([{ node: shapeIds[0]!, prop: "box", value: place(901) }])
      expect(last.ok).toBe(true)
      expect(client.view().nodes.get(shapeIds[0]!)).toMatchObject({ box: place(901) })
      expect(told).toEqual(want)
    }),
    { numRuns: 15 },
  )
})

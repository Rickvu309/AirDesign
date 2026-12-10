import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { layerMenuItems } from "./layer-menu-items"

const id = doom.nodeId
const [deckNode, row, slide, chart, plot, bar, top, plain, title] = [
  "d:1",
  "d:2",
  "d:3",
  "c:1",
  "c:2",
  "c:3",
  "c:4",
  "p:1",
  "p:2",
].map(id) as doom.NodeId[] as [
  doom.NodeId,
  doom.NodeId,
  doom.NodeId,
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
const layer = (node: doom.NodeId, type: "frame" | "shape" | "text", parent: doom.NodeId, x: number): doom.Write[] => [
  { node, prop: "type", value: type },
  { node, prop: "parent", value: at(parent) },
  { node, prop: "box", value: place(x) },
]

function deck(extra: () => readonly doom.Write[] = () => []): doom.Doom {
  const writes: doom.Write[] = [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    ...layer(plain, "shape", slide, 300),
    ...layer(chart, "frame", slide, 0),
    { node: chart, prop: "origin", value: { block: "column", props: { title: "Sales" } } },
    ...layer(plot, "frame", chart, 0),
    ...layer(bar, "shape", plot, 0),
    ...layer(top, "shape", plot, 50),
    ...extra(),
  ]
  const landed = doom.applyEdit(doom.emptyDoom, {
    once: "start",
    author: { kind: "person", id: "start" },
    writes,
    rev: doom.rev(1),
  })
  if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
  return landed
}

const kinds = (view: doom.Doom, ids: readonly doom.NodeId[]) => layerMenuItems(view, ids).map((item) => item.kind)

it("offers a block its detach, and no mask that would hide it when nothing sits above it", () => {
  expect(kinds(deck(), [chart])).toEqual(["detach"])
})

it("offers a block the mask a layer gets when a layer sits above it", () => {
  expect(
    kinds(
      deck(() => layer(title, "shape", slide, 600)),
      [chart],
    ),
  ).toEqual(["mask", "detach"])
})

it("offers a layer deep inside a block the mask only when a layer sits above it", () => {
  expect(kinds(deck(), [bar])).toEqual(["mask"])
  expect(kinds(deck(), [top])).toEqual([])
})

it("offers a shape below a block its mask, and a block with a shape no detach", () => {
  expect(kinds(deck(), [plain])).toEqual(["mask"])
  expect(kinds(deck(), [plain, chart])).toEqual([])
})

it("offers a detached block no detach", () => {
  expect(
    kinds(
      deck(() => [{ node: chart, prop: "origin", value: null }]),
      [chart],
    ),
  ).toEqual([])
})

it("always offers to remove a mask that is on", () => {
  expect(
    kinds(
      deck(() => [{ node: top, prop: "mask", value: true }]),
      [top],
    ),
  ).toEqual(["unmask"])
})

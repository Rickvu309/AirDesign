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
const layer = (node: doom.NodeId, type: "frame" | "shape", parent: doom.NodeId, x: number): doom.Write[] => [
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

const kinds = (view: doom.Doom, ids: readonly doom.NodeId[], canPaste = false) =>
  layerMenuItems(view, ids, { canPaste }).map((item) => item.kind)

const maskAndBlock = (view: doom.Doom, ids: readonly doom.NodeId[]) =>
  layerMenuItems(view, ids)
    .filter((item) => item.group === "mask")
    .map((item) => item.kind)

it("offers full layer actions for an ordinary top-most shape instead of an empty menu", () => {
  const items = layerMenuItems(deck(), [top])
  expect(items.map((item) => item.kind)).toEqual([
    "copy",
    "cut",
    "paste",
    "duplicate",
    "delete",
    "front",
    "forward",
    "backward",
    "back",
    "group",
    "frame",
    "flip-horizontal",
    "flip-vertical",
    "lock",
    "hide",
  ])
  expect(items.find((item) => item.kind === "paste")?.disabled).toBe(true)
  expect(items.find((item) => item.kind === "front")?.disabled).toBe(true)
  expect(items.find((item) => item.kind === "forward")?.disabled).toBe(true)
  expect(items.find((item) => item.kind === "backward")?.disabled).toBe(false)
  expect(items.find((item) => item.kind === "back")?.disabled).toBe(false)
})

it("enables paste when a clip is held and offers ungroup for frames", () => {
  const items = layerMenuItems(deck(), [chart], { canPaste: true })
  expect(items.find((item) => item.kind === "paste")?.disabled).toBe(false)
  expect(items.map((item) => item.kind)).toContain("ungroup")
  expect(items.map((item) => item.kind)).toContain("detach")
})

it("offers a block its detach, and no mask that would hide it when nothing sits above it", () => {
  expect(maskAndBlock(deck(), [chart])).toEqual(["detach"])
})

it("offers a block the mask a layer gets when a layer sits above it", () => {
  expect(
    maskAndBlock(
      deck(() => layer(title, "shape", slide, 600)),
      [chart],
    ),
  ).toEqual(["mask", "detach"])
})

it("offers a layer deep inside a block the mask only when a layer sits above it", () => {
  expect(maskAndBlock(deck(), [bar])).toEqual(["mask"])
  expect(maskAndBlock(deck(), [top])).toEqual([])
})

it("offers a shape below a block its mask, and a block with a shape no detach", () => {
  expect(maskAndBlock(deck(), [plain])).toEqual(["mask"])
  expect(maskAndBlock(deck(), [plain, chart])).toEqual([])
})

it("offers a detached block no detach", () => {
  expect(
    maskAndBlock(
      deck(() => [{ node: chart, prop: "origin", value: null }]),
      [chart],
    ),
  ).toEqual([])
})

it("always offers to remove a mask that is on", () => {
  expect(
    maskAndBlock(
      deck(() => [{ node: top, prop: "mask", value: true }]),
      [top],
    ),
  ).toEqual(["unmask"])
})

it("offers Remove mask targeting the active clipping mask when right-clicking a masked sibling", () => {
  const view = deck(() => [{ node: bar, prop: "mask", value: true }])
  const unmaskOnSibling = layerMenuItems(view, [top]).find((item) => item.kind === "unmask")
  expect(unmaskOnSibling).toEqual({ kind: "unmask", group: "mask", layers: [bar] })
  const unmaskOnBoth = layerMenuItems(view, [bar, top]).find((item) => item.kind === "unmask")
  expect(unmaskOnBoth).toEqual({ kind: "unmask", group: "mask", layers: [bar] })
})

it("offers Remove mask for a deep-selected child inside a masked group", () => {
  const view = deck(() => [{ node: plain, prop: "mask", value: true }])
  const unmaskOnChild = layerMenuItems(view, [top]).find((item) => item.kind === "unmask")
  expect(unmaskOnChild).toEqual({ kind: "unmask", group: "mask", layers: [plain] })
})

it("does not treat a hidden mask sibling as clipping layers above it", () => {
  const view = deck(() => [
    { node: bar, prop: "mask", value: true },
    { node: bar, prop: "hidden", value: true },
  ])
  expect(maskAndBlock(view, [top])).toEqual([])
})

it("toggles Lock/Unlock and Hide/Show labels based on selected layer state", () => {
  const lockedView = deck(() => [{ node: top, prop: "locked", value: true }])
  expect(kinds(lockedView, [top])).toContain("unlock")
  expect(kinds(lockedView, [top])).not.toContain("lock")

  const hiddenView = deck(() => [{ node: top, prop: "hidden", value: true }])
  expect(kinds(hiddenView, [top])).toContain("show")
  expect(kinds(hiddenView, [top])).not.toContain("hide")
})

it("returns no items for empty selection or non-layer nodes", () => {
  expect(layerMenuItems(deck(), [])).toEqual([])
  expect(layerMenuItems(deck(), [slide])).toEqual([])
})

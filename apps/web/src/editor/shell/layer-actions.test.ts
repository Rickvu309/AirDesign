import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it, vi } from "vitest"
import { geometryOf } from "@/editing/slide-geometry"
import { noSelection, type EditorClient, type Selection } from "../deck-session/index"
import { layerActionOptions, runLayerMenuItem, type LayerActionContext } from "./layer-actions"

const spot = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

function landed(view: doom.Doom, writes: readonly doom.Write[]): doom.Doom {
  const next = doom.applyEdit(view, {
    once: `test-${String(view.rev + 1)}`,
    author: { kind: "person", id: "test" },
    writes: writes.map((write) => {
      const was = view.revs.get(write.node)?.get(write.prop)
      return was === undefined ? write : { ...write, base: was }
    }),
    rev: doom.rev(view.rev + 1),
  })
  if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
  return next
}

function makeContext(initial: doom.Doom, slide: doom.NodeId, ids: readonly doom.NodeId[]) {
  let current = initial
  let nextId = 100
  let selection: Selection = { ids, inside: null }
  const onSelection = vi.fn((next: Selection) => {
    selection = next
  })
  const client = {
    deck: "deck-1",
    view: () => current,
    mint: () => doom.nodeId(`m:${String((nextId += 1))}`),
    push: (writes: readonly doom.Write[]) => {
      if (writes.length === 0) return { ok: true as const }
      current = landed(current, writes)
      return { ok: true as const }
    },
  } as unknown as EditorClient

  const measure = doom.measureWith({})
  const ctx = (): LayerActionContext => ({
    client,
    view: current,
    geometry: geometryOf(doom.resolveSlide(current, slide, measure)),
    measure,
    selection,
    slide,
    onSelection,
  })
  return { ctx, view: () => current, selection: () => selection, onSelection }
}

it("executes group, ungroup, flip, order, lock, hide, duplicate, copy/paste, delete and covered mask unmask via Doom edits", () => {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: [
          { type: "shape", name: "maskShape", props: { box: spot(100, 100, 200, 200), mask: true } },
          { type: "shape", name: "photo", props: { box: spot(100, 100, 200, 200) } },
          { type: "shape", name: "badge", props: { box: spot(400, 100, 80, 40) } },
        ],
      },
    ],
  })
  const slide = grown.slides[0]!
  const maskId = grown.ids.maskShape!
  const photoId = grown.ids.photo!
  const badgeId = grown.ids.badge!

  const harness = makeContext(grown.doom, slide, [photoId])
  const options = layerActionOptions(harness.ctx())
  const unmask = options.find((opt) => opt.key === "layer-unmask")
  expect(unmask).toBeDefined()
  unmask!.run()
  expect(doom.propOf(harness.view().nodes.get(maskId), "mask")).toBe(false)

  const flip = layerActionOptions(harness.ctx()).find((opt) => opt.key === "layer-flip-horizontal")
  expect(flip).toBeDefined()
  flip!.run()
  expect(doom.propOf(harness.view().nodes.get(photoId), "box")?.flipH).toBe(true)

  const toFront = layerActionOptions(harness.ctx()).find((opt) => opt.key === "layer-front")
  expect(toFront).toBeDefined()
  toFront!.run()
  expect(doom.childrenOf(harness.view(), slide).at(-1)?.id).toBe(photoId)

  const lock = layerActionOptions(harness.ctx()).find((opt) => opt.key === "layer-lock")
  expect(lock).toBeDefined()
  lock!.run()
  expect(doom.propOf(harness.view().nodes.get(photoId), "locked")).toBe(true)
  const unlock = layerActionOptions(harness.ctx()).find((opt) => opt.key === "layer-unlock")
  expect(unlock).toBeDefined()
  unlock!.run()
  expect(doom.propOf(harness.view().nodes.get(photoId), "locked")).toBe(false)

  const hide = layerActionOptions(harness.ctx()).find((opt) => opt.key === "layer-hide")
  expect(hide).toBeDefined()
  hide!.run()
  expect(doom.propOf(harness.view().nodes.get(photoId), "hidden")).toBe(true)
  const show = layerActionOptions(harness.ctx()).find((opt) => opt.key === "layer-show")
  expect(show).toBeDefined()
  show!.run()
  expect(doom.propOf(harness.view().nodes.get(photoId), "hidden")).toBe(false)

  const groupHarness = makeContext(harness.view(), slide, [photoId, badgeId])
  const groupOpt = layerActionOptions(groupHarness.ctx()).find((opt) => opt.key === "layer-group")
  expect(groupOpt).toBeDefined()
  groupOpt!.run()
  const [groupId] = groupHarness.selection().ids
  expect(groupId).toBeDefined()
  expect(groupHarness.view().nodes.get(groupId!)?.type).toBe("frame")

  const ungroupOpt = layerActionOptions(groupHarness.ctx()).find((opt) => opt.key === "layer-ungroup")
  expect(ungroupOpt).toBeDefined()
  ungroupOpt!.run()
  expect(groupHarness.selection().ids).toEqual([badgeId, photoId])

  const beforeCount = doom.childrenOf(groupHarness.view(), slide).length
  const copyOpt = layerActionOptions(groupHarness.ctx()).find((opt) => opt.key === "layer-copy")
  copyOpt!.run()
  const pasteOpt = layerActionOptions(groupHarness.ctx()).find((opt) => opt.key === "layer-paste")
  expect(pasteOpt).toBeDefined()
  pasteOpt!.run()
  expect(doom.childrenOf(groupHarness.view(), slide).length).toBe(beforeCount + 2)

  runLayerMenuItem({ kind: "delete", group: "clipboard", layers: groupHarness.selection().ids }, groupHarness.ctx())
  expect(groupHarness.selection()).toEqual(noSelection)
  expect(doom.childrenOf(groupHarness.view(), slide).length).toBe(beforeCount)
})

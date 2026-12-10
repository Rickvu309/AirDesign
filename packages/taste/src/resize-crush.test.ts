import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { faultAt } from "./catalog/index.js"
import { block, fitMeasure, formats, placementRules, refitBlocks, startRules, styles, variablesOf } from "./index.js"

const [theme, size] = [styles.find(({ id }) => id === "house")!.theme, formats[0]!.size]
const props = {
  periods: ["2022", "2023", "2024", "2025", "2026E"],
  parts: [
    ["Delivery", [80, 140, 210, 290, 370]],
    ["Dine-in", [520, 560, 590, 610, 630]],
    ["Takeaway", [210, 230, 240, 250, 260]],
    ["Wholesale and internationalisation partnerships", [40, 50, 60, 70, 85]],
  ],
  source: "Finance team",
}
let minted = 0
let edits = 0
const tab = (id: string): doom.Author => ({ kind: "person", id })

function placed() {
  const empty = doom.doomFromTree({ theme, size, slides: [{ children: [] }] }).doom
  const slide = doom.slidesOf(empty)[0]!.id
  const made = doom.intentWrites(
    empty,
    [{ op: "paste", parent: slide, piece: block("stacked-column", props, { theme, size }), box: { x: 120, y: 160 } }],
    { mint: () => doom.nodeId(`c:${String((minted += 1))}`), placement: placementRules, starts: startRules },
  )
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  const fold = landed(empty, made.writes, tab("a")).after
  return { fold, root: doom.childrenOf(fold, slide)[0]!.id }
}

function landed(fold: doom.Doom, writes: readonly doom.Write[], author: doom.Author) {
  const landing = doom.land(fold, writes, {
    author,
    once: `crush-${String((edits += 1))}`,
    measure: fitMeasure,
    starts: startRules,
    variables: variablesOf,
    refit: refitBlocks,
  })
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing
}

const crushed = (fold: doom.Doom, root: doom.NodeId) => {
  const node = fold.nodes.get(root)
  const box = doom.propOf(node, "box")!
  const room = { w: box.w, h: box.h }
  return faultAt(doom.propOf(node, "origin")!, doom.deckOf(fold), room, doom.propOf(node, "sizing"))
}

describe("a stacked column with a long part name, narrowed by hand", () => {
  it("stops a person's edge drag at the width its content needs, above the block's stated minimum", () => {
    const { fold, root } = placed()
    const box = doom.propOf(fold.nodes.get(root), "box")!
    expect(doom.propOf(fold.nodes.get(root), "sizing")?.minW).toBeLessThan(774)
    expect(
      crushed(
        {
          ...fold,
          nodes: new Map(fold.nodes).set(root, { ...fold.nodes.get(root)!, box: { ...box, w: 774 } } as doom.Node),
        },
        root,
      ),
    ).toBeDefined()
    const drag = landed(fold, [{ node: root, prop: "box", value: { ...box, w: 774 } }], tab("a"))
    expect(doom.propOf(drag.after.nodes.get(root), "box")!.w).toBeGreaterThan(774)
    expect(crushed(drag.after, root)).toBeUndefined()
  })

  it("is not left narrower than its content by two tabs, one recolouring and one dragging a corner", () => {
    const { fold, root } = placed()
    const box = doom.propOf(fold.nodes.get(root), "box")!
    const part = doom.descendantsOf(fold, root).find((node) => doom.propOf(node, "fills") !== undefined)!
    const recolour = landed(
      fold,
      [{ node: part.id, prop: "fills", value: [{ kind: "solid", color: { var: "accent2" } }] }],
      tab("a"),
    )
    const drag = landed(fold, [{ node: root, prop: "box", value: { ...box, w: 678, h: box.h - 40 } }], tab("b"))
    const server = [recolour, drag].reduce((at: doom.Doom, each) => {
      const next = doom.applyEdit(at, { ...doom.onTop(at, each.edit), rev: doom.rev(at.rev + 1) })
      return doom.isRefusal(next) ? at : next
    }, fold)
    expect(doom.propOf(server.nodes.get(root), "box")!.w).toBeGreaterThan(678)
    expect(crushed(server, root)).toBeUndefined()
  })
})

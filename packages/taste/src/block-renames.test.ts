import * as doom from "@airdesign/doom"
import { describe, expect, it, vi } from "vitest"

import { BlockPropertyError, block, formats, placementRules, startRules, styles } from "./index.js"
import { layersOf, measure, propsOf, rebuilt } from "./saved-decks/saved-decks.js"

vi.mock("../files/blocks/names.json", () => ({
  default: { bar: "bar", "bar-chart": "bar", "old-ribbon": null },
}))

const { theme } = styles[0]!
const [wide, standard] = formats.map(({ size }) => size)
const room = { w: 1400, h: 640 }
const asked = { title: "Margins held in every region" }

const rootOf = (fold: doom.Doom) => doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id)[0]!

function savedAs(name: string): { readonly fold: doom.Doom; readonly root: doom.Node } {
  const tree = block("bar", {}, { theme, size: wide!, room })
  const props = tree.props as { readonly origin: doom.Props["origin"] }
  const fold = doom.doomFromTree({
    theme,
    size: wide!,
    slides: [
      { children: [{ ...tree, props: { ...props, origin: { ...props.origin, block: name } } } as doom.TreeNode] },
    ],
  }).doom
  return { fold, root: rootOf(fold) }
}

let switches = 0

function resized(fold: doom.Doom, size: doom.Props["size"]): doom.Doom {
  const session = doom.intentSession(fold, {
    author: { kind: "person", id: "renames" },
    once: `renames-${String((switches += 1))}`,
    mint: () => doom.nodeId(`renamed:${String((switches += 1))}`),
    placement: placementRules,
    starts: startRules,
    measure,
  })
  const stepped = session.step({ op: "variables", size: { w: size.w, h: size.h }, theme }, false).next()
  if (!stepped.done || doom.isRefusal(stepped.value)) throw new Error(JSON.stringify(stepped.value))
  const done = session.finish()
  if (doom.isRefusal(done)) throw new Error(JSON.stringify(done))
  return done.after
}

const drawingOf = (fold: doom.Doom) =>
  layersOf({ fold, root: rootOf(fold) }).map(({ path, node }) => {
    const { origin: _origin, revs: _revs, ...props } = propsOf(fold, node)
    return [path, props]
  })

const originOf = (fold: doom.Doom) => doom.propOf(rootOf(fold), "origin")

function refusalOf(attempt: () => unknown): unknown {
  try {
    attempt()
  } catch (error) {
    return error
  }
  return undefined
}

describe("a saved deck holding a block under an old name", () => {
  it("rebuilds under the new name with the asked props", () => {
    const old = savedAs("bar-chart")
    const now = savedAs("bar")
    const after = rebuilt(old.fold, old.root, asked)
    const fresh = rebuilt(now.fold, now.root, asked)
    if (typeof after === "string" || typeof fresh === "string") throw new Error(String(after))
    expect(originOf(after)?.block).toBe("bar")
    expect(drawingOf(after)).toEqual(drawingOf(fresh))
  })

  it("redraws under the new name on a format switch, as the block under its new name does", () => {
    const after = resized(savedAs("bar-chart").fold, standard!)
    const fresh = resized(savedAs("bar").fold, standard!)
    expect(originOf(after)?.block).toBe("bar")
    expect(drawingOf(after)).toEqual(drawingOf(fresh))
  })

  it("places by its old name as the block under its new name", () => {
    const placed = block("bar-chart", {}, { theme, size: wide!, room })
    expect((placed.props as { readonly origin: doom.Props["origin"] }).origin.block).toBe("bar")
  })
})

describe("a saved deck holding a retired block", () => {
  it("keeps its layers through a format switch", () => {
    const saved = savedAs("old-ribbon")
    const after = resized(saved.fold, standard!)
    expect(originOf(after)?.block).toBe("old-ribbon")
    expect(doom.descendantsOf(after, rootOf(after).id)).toHaveLength(
      doom.descendantsOf(saved.fold, saved.root.id).length,
    )
  })

  it("refuses a rebuild with a reason an agent can act on", () => {
    const { fold, root } = savedAs("old-ribbon")
    const refusal = refusalOf(() => rebuilt(fold, root, asked))
    expect(refusal).toBeInstanceOf(BlockPropertyError)
    expect((refusal as Error).message).toMatch(/^The old-ribbon block was retired/u)
    expect((refusal as Error).message).not.toMatch(/closest spelling/u)
  })
})

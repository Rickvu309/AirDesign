import * as doom from "@airdesign/doom"
import { block, newDeckTheme } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { rebuiltBlocks } from "./template-blocks.js"

const size = { w: 1920, h: 1080 }
const room = { w: 1400, h: 640 }
const half: doom.Draw = () => 0.5

function deckHolding(name: string) {
  const tree = block("bar", { title: "Kestrel revenue" }, { theme: newDeckTheme, size, room })
  const props = tree.props as { readonly origin: doom.Props["origin"] }
  const origin = { ...props.origin, block: name }
  return doom.doomFromTree({
    theme: newDeckTheme,
    size,
    slides: [{ children: [{ ...tree, props: { ...props, origin } } as doom.TreeNode] }],
  }).doom
}

const blockOn = (fold: doom.Doom) => doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id)[0]

describe("rebuilding blocks for a template", () => {
  it("keeps a block whose name no definition holds, as plain layers the redaction covers", () => {
    const saved = deckHolding("retired-chart")
    const layers = doom.descendantsOf(saved, blockOn(saved)!.id).length
    const after = rebuiltBlocks(saved, half)
    const kept = blockOn(after)
    expect(kept?.id).toBe(blockOn(saved)!.id)
    expect(doom.descendantsOf(after, kept!.id)).toHaveLength(layers)
    expect([kept!, ...doom.descendantsOf(after, kept!.id)].some((node) => doom.propOf(node, "origin"))).toBe(false)
  })

  it("redraws a known block from its sample", () => {
    const saved = deckHolding("bar")
    const after = rebuiltBlocks(saved, half)
    expect(doom.propOf(blockOn(after), "origin")?.block).toBe("bar")
    expect(JSON.stringify(doom.propOf(blockOn(after), "origin")?.props)).not.toContain("Kestrel")
  })
})

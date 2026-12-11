import { budgeted } from "@airdesign/agent"
import * as doom from "@airdesign/doom"
import { block, newDeckTheme } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { rebuildLimits, rebuildMs, rebuiltBlockSteps } from "./template-blocks.js"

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

function rebuiltBlocks(source: doom.Doom, draw: doom.Draw, cpu?: () => number) {
  return budgeted(
    () => {
      const steps = rebuiltBlockSteps(source, draw)
      let step = steps.next()
      let turns = 0
      while (step.done !== true) {
        turns += 1
        step = steps.next()
      }
      return Object.assign(step.value, { turns })
    },
    rebuildLimits,
    cpu,
  )
}

const bar = block("bar", { title: "Kestrel" }, { theme: newDeckTheme, size, room })

function planted(frames: number): doom.Doom {
  return doom.doomFromTree({
    theme: newDeckTheme,
    size,
    slides: Array.from({ length: frames }, () => ({ children: [bar] })),
  }).doom
}

const linkedIn = (fold: doom.Doom) => [...fold.nodes.values()].filter((node) => doom.propOf(node, "origin")).length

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

  it("stops rebuilding once its own work on the thread reaches the bound, and detaches the blocks left", () => {
    const made = [8, 16, 32].map((frames) => {
      let now = 0
      const cpu = () => (now += 3_000)
      const source = planted(frames)
      expect(linkedIn(source)).toBe(frames)
      const after = rebuiltBlocks(source, half, cpu)
      expect(doom.slidesOf(after).map((slide) => doom.childrenOf(after, slide.id).length)).toEqual(
        Array.from({ length: frames }, () => 1),
      )
      return { built: linkedIn(after), turns: after.turns }
    })
    expect(made[0]!.built).toBeGreaterThan(0)
    expect(made[0]!.built).toBeLessThan(8)
    expect(made).toEqual([made[0], made[0], made[0]])
  })

  it("counts only its own stretches on the thread, not the work others do while it waits", () => {
    let now = 0
    const after = budgeted(
      () => {
        const steps = rebuiltBlockSteps(planted(8), half)
        let step = steps.next()
        while (step.done !== true) {
          now += rebuildMs
          step = steps.next()
        }
        return step.value
      },
      rebuildLimits,
      () => now,
    )
    expect(linkedIn(after)).toBe(8)
  })

  it("hands the thread back before each block and each try", () => {
    const saved = deckHolding("bar")
    expect(rebuiltBlocks(saved, half).turns).toBe(2)
  })
})

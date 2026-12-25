import { budgeted, printsAwayNow, printsOf } from "@airdesign/agent"
import * as doom from "@airdesign/doom"
import { block, keptDrawing, newDeckTheme } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { rebuildLimits, rebuildMs, rebuiltBlockSteps } from "./template-blocks.js"
import { printPlainly } from "../platform/testing/plain-prints.js"

printPlainly()

const size = { w: 1920, h: 1080, product: "deck" as const }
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

const arc = (r: number, start: number, end: number) =>
  Array.from({ length: 33 }, (_, at) => {
    const angle = ((start + ((end - start) * at) / 32) * Math.PI) / 180
    return [r * Math.cos(angle), r * Math.sin(angle)].map((n) => Math.round(n * 1000) / 1000)
  })

function eye(azimuth: number) {
  const parts: Record<string, unknown>[] = []
  const section = (name: string, material: string, profile: readonly (readonly number[])[]) =>
    parts.push({
      name,
      material,
      shape: { kind: "lathe", profile, sweep: 180, segments: 48 },
      at: [0, parts.length * 0.06, 0],
      rotate: [180, 90, 0],
    })
  const coat = (name: string, material: string, r: number, inner: number, start: number) =>
    section(name, material, [...arc(r, start, 180), ...arc(inner, 180, start)])
  coat("Sclera", "Plastic", 40, 37, 32)
  coat("Choroid", "Copper", 37, 35, 38)
  coat("Retina", "Brass", 35, 33, 58)
  section("Iris", "Enamel", [
    [30, 21],
    [32, 5],
    [30.3, 5],
    [27, 20],
  ])
  parts.push({
    name: "Lens",
    material: "Glass",
    shape: { kind: "sphere", radius: 16, segments: 64 },
    at: [-22, 0, 0],
    scale: [0.5, 1, 1],
  })
  const materials = ["Plastic", "Copper", "Brass", "Glass", "Enamel"].map((name) => ({
    name,
    finish: name.toLowerCase(),
  }))
  return { parts, camera: { azimuth, elevation: 14 }, studio: { materials, exposure: 1.1, ground: 0 } }
}

const threadMs = () => {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1000
}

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

  it(
    "rebuilds a studio figure whose print is no longer kept without a step holding the thread 2 s",
    { timeout: 300_000 },
    async () => {
      const kept = printsOf("drawing")
      const drawn = async (azimuth: number): Promise<doom.TreeNode> => {
        const made = printsAwayNow(() => block("figure", eye(azimuth), { theme: newDeckTheme, size, room }), kept)
        if ("value" in made) return made.value
        if ("error" in made) throw made.error
        await made.warm
        return drawn(azimuth)
      }
      const tree = await drawn(155)
      for (const turn of [1, 2, 3, 4]) await drawn(155 + turn)
      const saved = doom.doomFromTree({ theme: newDeckTheme, size, slides: [{ children: [tree] }] }).doom
      keptDrawing({ block: "figure", props: {} }, { kind: "print", key: "full", asset: "x".repeat(40_000_000) })
      const steps = rebuiltBlockSteps(saved, half, printsOf("template"))
      let longest = 0
      let step = steps.next()
      for (;;) {
        if (step.value instanceof Promise) await step.value
        if (step.done === true) break
        const since = threadMs()
        step = steps.next()
        longest = Math.max(longest, threadMs() - since)
      }
      expect(longest).toBeLessThan(2_000)
      expect(doom.propOf(blockOn(step.value), "origin")?.block).toBe("figure")
    },
  )

  it("hands the thread back before each block and each try", () => {
    const saved = deckHolding("bar")
    expect(rebuiltBlocks(saved, half).turns).toBe(2)
  })
})

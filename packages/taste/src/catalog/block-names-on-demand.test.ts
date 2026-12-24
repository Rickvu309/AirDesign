import * as doom from "@airdesign/doom"
import { describe, expect, it, vi } from "vitest"

import shipped from "../../files/blocks/names.json" with { type: "json" }
import { placementRules, refitBlocks, startContent, startRules, styles, variablesOf } from "../index.js"
import { measure } from "../testing/hand-edits.js"
import * as onDemand from "./block-names-on-demand.js"
import { blockLoaders, bundledBlocks } from "./block-loaders.js"

vi.mock("./block-names.js", () => import("./block-names-on-demand.js"))

const full = await vi.importActual<typeof import("./block-names.js")>("./block-names.js")
const names = Object.values(blockLoaders).flatMap((loaders) => Object.keys(loaders))
const [first, second] = styles
const look = { theme: first!.theme, size: { w: 1920, h: 1080, product: "deck" as const } }

const switched = (fold: doom.Doom) =>
  doom.intentWrites(fold, [{ op: "variables", theme: second!.theme }], {
    mint: () => doom.nodeId("minted"),
    placement: placementRules,
    starts: startRules,
  })

describe("the browser's block catalog", () => {
  it("has the same names as the full catalog", () => {
    expect(Object.keys(onDemand).sort()).toEqual(Object.keys(full).sort())
    const same: typeof full = onDemand
    expect(same).toBe(onDemand)
  })

  it("lists a loader or a bundled definition for every block in the full catalog", () => {
    expect([...names, ...Object.keys(bundledBlocks)].sort()).toEqual([...full.blockDefinitions.keys()].sort())
  })

  it("draws slide starts before any block loads", () => {
    expect(onDemand.unloadedBlocks(["table"])).toEqual([])
    expect(startContent(look).grid).toHaveLength(1)
  })

  it("moves every block whose code has not loaded, and needs its code only for a new size", async () => {
    await onDemand.loadBlocks(["pie"])
    const tree = (await import("./index.js")).block("pie", {}, look)
    const fold = doom.doomFromTree({ ...look, slides: [{ children: [tree] }] }).doom
    const root = doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id)[0]!
    const origin = doom.propOf(root, "origin")!
    const box = doom.propOf(root, "box")!
    const unloaded = names.filter((name) => onDemand.unloadedBlocks([name]).length === 1)
    expect(unloaded).toContain("figure")
    const landed = (block: string, value: typeof box) => {
      const renamed = doom.applyEdit(fold, {
        once: "rename",
        author: { kind: "person", id: "test" },
        writes: [{ node: root.id, prop: "origin", value: { ...origin, block } }],
        rev: doom.rev(fold.rev + 1),
      })
      if (doom.isRefusal(renamed)) throw new Error(JSON.stringify(renamed))
      return doom.land(renamed, [{ node: root.id, prop: "box", value }], {
        author: { kind: "person", id: "test" },
        once: `${block}-${String(value.x)}-${String(value.w)}`,
        measure,
        starts: startRules,
        variables: variablesOf,
        refit: refitBlocks,
      })
    }
    const moved = unloaded.filter((block) => {
      try {
        const landing = landed(block, { ...box, x: box.x + 10, y: box.y + 20 })
        return !doom.isRefusal(landing) && doom.propOf(landing.after.nodes.get(root.id), "box")?.x === box.x + 10
      } catch {
        return false
      }
    })
    expect(moved).toEqual(unloaded)
    expect(onDemand.unloadedBlocks(unloaded)).toEqual(unloaded)
    expect(() => landed("figure", { ...box, w: box.w - 100 })).toThrow("The figure block has not loaded yet")
  })

  it("refuses a style switch over a block that has not loaded, rather than skipping it", async () => {
    await onDemand.loadBlocks(["pie"])
    const tree = (await import("./index.js")).block("pie", {}, look)
    const fold = doom.doomFromTree({ ...look, slides: [{ children: [tree] }] }).doom
    const root = doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id)[0]!
    const origin = doom.propOf(root, "origin")!
    const unloaded = names.find((name) => onDemand.unloadedBlocks([name]).length === 1)!
    const renamed = doom.applyEdit(fold, {
      once: "rename",
      author: { kind: "person", id: "test" },
      writes: [{ node: root.id, prop: "origin", value: { ...origin, block: unloaded } }],
      rev: doom.rev(fold.rev + 1),
    })
    if (doom.isRefusal(renamed)) throw new Error(JSON.stringify(renamed))
    expect(() => switched(renamed)).toThrow(`The ${unloaded} block has not loaded yet`)
    await onDemand.loadBlocks([unloaded])
    expect(doom.isRefusal(switched(renamed))).toBe(false)
  })

  it("maps renamed names, ignores retired and unknown ones, and loads each block once", async () => {
    const renamed = Object.entries(shipped as Record<string, string | null>).find(
      ([old, now]) => now !== null && old !== now,
    )
    const retired = Object.entries(shipped as Record<string, string | null>).find(([, now]) => now === null)
    const wanted = [...(renamed === undefined ? [] : [renamed[0]]), ...(retired === undefined ? [] : [retired[0]])]
    const asked = onDemand.unloadedBlocks([...wanted, "no-such-block"])
    expect(asked).toEqual(
      renamed === undefined || onDemand.unloadedBlocks([renamed[1]!]).length === 0 ? [] : [renamed[1]],
    )
    await Promise.all([onDemand.loadBlocks(names), onDemand.loadBlocks(names)])
    expect(onDemand.unloadedBlocks(names)).toEqual([])
  })

  it("gives back the very definitions the full catalog holds, and the same facts for data blocks", async () => {
    await onDemand.loadBlocks(names)
    const facts = (definition: ReturnType<typeof full.definitionNamed>) => {
      const { name, need, purpose, forms, layout } = definition!
      return { name, need, purpose, forms, layout, props: Object.keys(definition!.props) }
    }
    const rebuilt = names.filter((name) => onDemand.definitionNamed(name) !== full.definitionNamed(name))
    expect(rebuilt).toEqual(["hero-picture", "picture-with-caption", "statement"])
    for (const name of rebuilt) expect(facts(onDemand.definitionNamed(name))).toEqual(facts(full.definitionNamed(name)))
  })
})

describe("a block chunk that fails to load", () => {
  it("leaves the block unloaded and loads it on the next ask", async () => {
    vi.resetModules()
    let fail = true
    vi.doMock("./block-loaders.js", async () => {
      const actual = await vi.importActual<typeof import("./block-loaders.js")>("./block-loaders.js")
      const real = actual.blockLoaders
      return {
        ...actual,
        blockLoaders: {
          ...real,
          state: {
            ...real.state,
            statement: () => (fail ? Promise.reject(new Error("chunk gone")) : real.state.statement()),
          },
        },
      }
    })
    const fresh = await import("./block-names-on-demand.js")
    await expect(fresh.loadBlocks(["statement"])).rejects.toThrow("chunk gone")
    expect(fresh.unloadedBlocks(["statement"])).toEqual(["statement"])
    expect(() => fresh.definitionNamed("statement")).toThrow("The statement block has not loaded yet")
    fail = false
    await fresh.loadBlocks(["statement"])
    expect(fresh.unloadedBlocks(["statement"])).toEqual([])
  })
})

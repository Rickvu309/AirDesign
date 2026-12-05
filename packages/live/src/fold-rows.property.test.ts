import * as doom from "@airdesign/doom"
import { foldToJson, testTheme } from "@airdesign/doom/testing"
import fc from "fast-check"
import { afterEach, beforeEach, expect, it } from "vitest"
import { installIndexedDb } from "./browser-fixtures.js"
import { deleteDatabase } from "./device.js"
import { deviceStorage } from "./doom-storage.js"

const person: doom.Author = { kind: "person", id: "tab" }

const grown = doom.doomFromTree({
  theme: testTheme,
  slides: Array.from({ length: 2 }, (_, slide) => ({
    children: Array.from({ length: 3 }, (_, shape) => ({
      type: "shape" as const,
      name: `${String(slide)}.${String(shape)}`,
    })),
  })),
})
const layers = Object.values(grown.ids)

const sorted = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sorted)
    : typeof value === "object" && value !== null
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([one], [two]) => (one < two ? -1 : 1))
            .map(([key, each]) => [key, sorted(each)]),
        )
      : value

const shape = (fold: doom.Doom) => JSON.stringify(sorted(foldToJson(fold)))

type Step = { readonly tab: number; readonly kind: "land" | "write" | "read" | "back"; readonly layer: number }

const step: fc.Arbitrary<Step> = fc.record({
  tab: fc.nat(2),
  kind: fc.constantFrom(
    "land" as const,
    "land" as const,
    "write" as const,
    "write" as const,
    "read" as const,
    "back" as const,
  ),
  layer: fc.nat(layers.length - 1),
})

beforeEach(installIndexedDb)
afterEach(deleteDatabase)

let deck = 0

it("reads back only a fold some tab wrote whole, however tabs land, write and fall behind in turn", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 24 }), async (steps) => {
      const name = `mix${String((deck += 1))}`
      const tabs = [0, 1, 2].map(() => ({ storage: deviceStorage(name), folds: [grown.doom] }))
      await tabs[0]!.storage.write({ fold: grown.doom, queue: [] })
      const written = new Set([shape(grown.doom)])
      let once = 0
      for (const { tab, kind, layer } of steps) {
        const at = tabs[tab]!
        const fold = at.folds.at(-1)!
        if (kind === "land") {
          once += 1
          const next = doom.applyEdit(fold, {
            once: `t${String(tab)}-${String(once)}`,
            author: person,
            writes: [{ node: layers[layer]!, prop: "name", value: `tab ${String(tab)} edit ${String(once)}` }],
            rev: doom.rev(fold.rev + 1),
          })
          if (!doom.isRefusal(next)) at.folds.push(next)
        } else if (kind === "back") {
          if (at.folds.length > 1) at.folds.pop()
        } else if (kind === "write") {
          await at.storage.write({ fold })
          written.add(shape(fold))
        } else {
          const read = (await deviceStorage(name).read())?.fold
          if (read !== undefined) expect(written).toContain(shape(read))
        }
      }
      const last = (await deviceStorage(name).read())?.fold
      if (last !== undefined) expect(written).toContain(shape(last))
    }),
    { numRuns: 60 },
  )
})

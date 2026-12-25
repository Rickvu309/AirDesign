import { describe, expect, it } from "vitest"

import { parts } from "../parts/index.js"
import { partSamples } from "./part-samples/index.js"
import { looks, units } from "./units.js"

describe("units", () => {
  it("lists every block, part, kit piece and slide start, each part with samples", () => {
    const all = units()
    expect([...new Set(all.map(({ kind }) => kind))].sort()).toEqual(["block", "kit", "part", "start"])
    expect(all.filter(({ kind }) => kind === "part").map(({ name }) => name)).toEqual(parts.map(({ name }) => name))
    expect(parts.filter(({ name }) => partSamples[name] === undefined)).toEqual([])
    expect(looks()).toHaveLength(32)
  })
})

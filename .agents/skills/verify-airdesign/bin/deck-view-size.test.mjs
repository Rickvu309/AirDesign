import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { baseSize, deckViewFiles, growth, sizeOf } from "./deck-view-size.mjs"

const manifest = {
  "deck-view.html": { file: "assets/deck-view.js", imports: ["_shared.js"], css: ["assets/deck-view.css"] },
  "_shared.js": { file: "assets/shared.js", imports: ["_deep.js"], css: ["assets/shared.css"] },
  "_deep.js": { file: "assets/deep.js", imports: ["_shared.js"] },
  "index.html": { file: "assets/editor.js", imports: ["_shared.js"] },
  "_lazy.js": { file: "assets/lazy.js" },
}

describe("the deck view bundle", () => {
  it("is the entry with its static imports and their styles, not the editor's or lazy chunks", () => {
    expect(deckViewFiles(manifest)).toEqual([
      "assets/deck-view.css",
      "assets/deck-view.js",
      "assets/deep.js",
      "assets/shared.css",
      "assets/shared.js",
    ])
  })

  it("refuses a build without the deck view entry", () => {
    expect(() => deckViewFiles({ "index.html": manifest["index.html"] })).toThrow("no deck-view.html entry")
  })

  it("sums raw and gzip bytes and measures growth against the base", () => {
    const size = sizeOf(["a", "b"], (file) => Buffer.from(file.repeat(100)))
    expect(size).toMatchObject({ bytes: 200, files: 2 })
    expect(growth({ bytes: 1000 }, { bytes: 1020 })).toBeCloseTo(0.02)
  })

  it("reads the base's size from the cache by commit and probe version without building", () => {
    const folder = mkdtempSync(path.join(os.tmpdir(), "deck-view-size-"))
    try {
      const cache = path.join(folder, "cache.json")
      writeFileSync(cache, JSON.stringify({ "abc v1": { bytes: 10, gzip: 5, files: 1 } }))
      const measureAt = () => {
        throw new Error("built the base")
      }
      expect(baseSize(".", "abc", folder, { cache, measureAt, probe: "v1" })).toEqual({
        bytes: 10,
        gzip: 5,
        files: 1,
        cached: true,
      })
      expect(JSON.parse(readFileSync(cache, "utf8"))).toHaveProperty(["abc v1"])
      expect(() => baseSize(".", "abc", folder, { cache, measureAt, probe: "v2" })).toThrow()
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })
})

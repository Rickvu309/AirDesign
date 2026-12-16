import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { partsOf } from "./testing/parts-of.js"
import { block, blocks, formats, styles } from "./index.js"
import { parts } from "./parts/index.js"

const doomSource = fileURLToPath(new URL("../../doom/src", import.meta.url))

const doomNaming = (word: string) =>
  readdirSync(doomSource, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts"))
    .filter((file) => readFileSync(`${doomSource}/${file}`, "utf8").includes(word))

describe("a block added without the core", () => {
  it("places the keyboard shortcuts block with its own keycaps", () => {
    expect(blocks().map(({ name }) => name)).toContain("keyboard-shortcuts")
    expect(parts.map(({ name }) => name)).not.toContain("keycap")
    expect(partsOf("keyboard-shortcuts")).not.toContain("keycap")
    const { theme } = styles[0]!
    expect(block("keyboard-shortcuts", {}, { theme, size: formats[0]!.size })).toMatchObject({
      props: { origin: { block: "keyboard-shortcuts" } },
    })
  })

  it("leaves Doom unaware of either, so neither needed a Doom change", () => {
    expect([...doomNaming("keycap"), ...doomNaming("keyboard-shortcuts")]).toEqual([])
  })
})

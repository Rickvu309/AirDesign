import { existsSync, readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import core from "../files/variables/core.json" with { type: "json" }
import standard from "../files/variables/formats/standard.json" with { type: "json" }
import wide from "../files/variables/formats/wide.json" with { type: "json" }
import { definitions } from "./catalog/block-list.js"
import { blockVariablesByNeed } from "./variables/testing.js"

const blockNeeds = new Map<string, string>([
  ["stage-layout.ts", "explain"],
  ["stage-poster.ts", "explain"],
  ["poster-pairs.ts", "explain"],
  ["stage-wires.ts", "explain"],
  ["stage-card.ts", "explain"],
  ["stage-fill.ts", "explain"],
  ["stage-room.ts", "explain"],
  ["stage-gutters.ts", "explain"],
  ["stage-spots.ts", "explain"],
  ["stage-fields.ts", "explain"],
  ["stage-words.ts", "explain"],
  ["stage-column.ts", "explain"],
  ["stage-grid.ts", "explain"],
  ["stage-turns.ts", "explain"],
  ["stage-drops.ts", "explain"],
  ["stage-block.ts", "explain"],
  ["stage-widths.ts", "explain"],
  ["stage-needs.ts", "explain"],
  ["stage-gaps.ts", "explain"],
  ["stage-labels.ts", "explain"],
  ["figure-sizes.ts", "explain"],
])
const readers = new Map<string, Set<string>>()

const read = (owner: string, file: URL) => {
  const source = readFileSync(file, "utf8").replace(/"[^"\n]+":/g, "")
  for (const [name] of source.matchAll(/\b(?:sizing|layout\.region)\.[\w.-]+/g)) {
    const known = readers.get(name) ?? new Set<string>()
    known.add(owner)
    readers.set(name, known)
  }
}

for (const need of new Set(definitions.map(({ need }) => need))) {
  const folder = new URL(`./blocks/${need}/`, import.meta.url)
  if (!existsSync(folder)) continue
  for (const file of readdirSync(folder, { recursive: true, encoding: "utf8" }))
    if (
      (file.endsWith(".ts") || file.endsWith("/block.json")) &&
      !file.endsWith(".test.ts") &&
      !file.includes("/testing/")
    )
      read(need, new URL(file, folder))
}

for (const shared of ["./families/", "./parts/"]) {
  const folder = new URL(shared, import.meta.url)
  for (const file of readdirSync(folder, { recursive: true, encoding: "utf8" }))
    if (file.endsWith(".ts") && !file.endsWith(".test.ts") && !file.includes("testing/"))
      read(blockNeeds.get(file.split("/").at(-1)!) ?? "shared", new URL(file, folder))
}

const needFolder = "../files/variables/by-need/"
for (const [folder, suffix] of [
  ["./", ".ts"],
  ["../files/procedures/kit/", ".json"],
  ["../files/variables/", ".json"],
  ["../files/variables/by-part/", ".json"],
  [needFolder, ".json"],
] as const) {
  const dir = new URL(folder, import.meta.url)
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(suffix) || file.endsWith(".test.ts")) continue
    read("shared", new URL(file, dir))
  }
}

const needOf = (name: string) => {
  const owners = readers.get(name)
  return owners?.size === 1 && !owners.has("shared") ? [...owners][0] : undefined
}

describe("block variables", () => {
  it("registers every need file", () => {
    expect(readdirSync(new URL(needFolder, import.meta.url)).toSorted()).toEqual(
      Object.keys(blockVariablesByNeed)
        .map((need) => `${need}.json`)
        .toSorted(),
    )
  })

  it("keeps each block variable in the file for its need", () => {
    const misplaced = Object.entries(blockVariablesByNeed).flatMap(([need, layers]) => {
      const names = new Set(Object.values(layers).flatMap((layer) => Object.keys(layer)))
      return [...names].flatMap((name) => {
        if (name.startsWith("part.")) return []
        const owner = needOf(name)
        return owner === need ? [] : [`${need}.json: ${name} belongs in ${owner ?? "shared variables"}`]
      })
    })
    expect(misplaced).toEqual([])
  })

  it("keeps variables used by only one need out of the shared files", () => {
    const misplaced = Object.entries({ core, standard, wide }).flatMap(([file, layer]) =>
      Object.keys(layer).flatMap((name) => {
        const need = needOf(name)
        return need === undefined ? [] : [`${file}.json: ${name} belongs in by-need/${need}.json`]
      }),
    )
    expect(misplaced).toEqual([])
  })
})

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { blocksByNeed as listedBlocks, definitions } from "./catalog/block-list.js"
import { partVariablesByName } from "./variables/testing.js"
import { parts } from "./parts/index.js"
import { fixtures } from "./testing/fixtures/index.js"
import { measuresByNeed as listedMeasures } from "./testing/measures/index.js"

const moduleFiles = (folder: string) =>
  readdirSync(new URL(folder, import.meta.url))
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && file !== "index.ts")
    .map((file) => `${folder}${file}`)

const blockFolderFiles = (name: string) =>
  readdirSync(new URL("./blocks/", import.meta.url), { recursive: true, encoding: "utf8" })
    .filter((file) => /^[a-z]+\/[\w-]+\/(?:testing\/)?[\w-]+\.ts$/.test(file) && file.endsWith(`/${name}`))
    .map((file) => `./blocks/${file}`)

const exportsIn = async (file: string) =>
  Object.values(await import(file)).map((value: unknown) => ({ file: file.slice(2), value }))

const partFiles = readdirSync(new URL("./parts/", import.meta.url), { recursive: true, encoding: "utf8" })
  .filter((file) => /^[\w-]+\/part\.ts$/.test(file))
  .map((file) => `./parts/${file}`)

const exportsOf = async (files: readonly string[]) => (await Promise.all(files.map(exportsIn))).flat()

type Definition = (typeof definitions)[number]

const isBlock = (value: unknown): value is Definition =>
  typeof value === "object" && value !== null && "need" in value && "build" in value && "minimumOf" in value

const isPart = (value: unknown) =>
  typeof value === "object" && value !== null && "tier" in value && "group" in value && "build" in value

const isMeasureSet = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" &&
  value !== null &&
  Object.keys(value).length > 0 &&
  Object.values(value).every((each) => typeof each === "function")

const inNameOrder = (names: readonly string[]) => names.toSorted((a, b) => (a < b ? -1 : a > b ? 1 : 0))

const listedIn = new Map<unknown, string>(
  Object.entries(listedBlocks).flatMap(([need, listed]) => listed.map((block): [unknown, string] => [block, need])),
)

describe("block registration", () => {
  it.each(blockFolderFiles("block.ts"))("lists the blocks in %s under their needs", async (file) => {
    const unlisted = (await exportsIn(file))
      .flatMap(({ value }) => (isBlock(value) ? [value] : []))
      .filter((block) => listedIn.get(block) !== block.need)
      .map(({ name, need }) => `${name} is not in src/catalog/by-need/${need}.ts; run pnpm regen`)
    expect(unlisted).toEqual([])
  })

  it.each(["block-hand-edits", "block-style-switch", "quality-cards"])(
    "gives every need its own files in %s, split files numbered 1 to their total",
    (folder) => {
      const files = readdirSync(new URL(`./${folder}/`, import.meta.url))
      const needOf = (file: string) => file.replace(/(?:-\d+)?\.test\.ts$/, "")
      expect([...new Set(files.map(needOf))].toSorted()).toEqual(Object.keys(listedBlocks).toSorted())
      for (const need of new Set(files.map(needOf))) {
        const split = files.filter((file) => needOf(file) === need && file !== `${need}.test.ts`)
        const calls = split.map((file) =>
          /\(\s*"[^"]+",\s*(\d+),\s*(\d+)\s*\)/
            .exec(readFileSync(new URL(`./${folder}/${file}`, import.meta.url), "utf8"))
            ?.slice(1)
            .map(Number),
        )
        expect(
          calls.toSorted((a, b) => (a?.[0] ?? 0) - (b?.[0] ?? 0)),
          need,
        ).toEqual(split.map((_, index) => [index + 1, split.length]))
      }
    },
  )

  it.each([
    "./calendar-heat-map-hand-edits.test.ts",
    "./calendar-heat-map-style-switch.test.ts",
    "./calendar-style-switch.test.ts",
    "./waffle-style-switch.test.ts",
  ])("runs %s separately from the need suites", (file) => {
    expect(existsSync(new URL(file, import.meta.url))).toBe(true)
  })

  it.each(Object.entries(listedBlocks))("lists only %s blocks, in name order", (need, listed) => {
    const names = listed.map(({ name }) => name)
    expect(listed.filter((block) => block.need !== need).map(({ name }) => name)).toEqual([])
    expect(names).toEqual(inNameOrder(names))
  })

  it("gives every block, written as code or as a definition file, a name no other block holds", () => {
    const names = definitions.map(({ name }) => name)
    expect(names.filter((name, at) => names.indexOf(name) !== at)).toEqual([])
  })

  it("lists every measures file in the list of its block's need", async () => {
    const needOf = new Map(definitions.map(({ name, need }) => [name, need]))
    const listed = new Set(Object.values(listedMeasures).flatMap((each) => Object.values(each)))
    const measureFiles = [...moduleFiles("./testing/measures/"), ...blockFolderFiles("measure.ts")]
    const unlisted = (await Promise.all(measureFiles.map(exportsIn)))
      .flat()
      .filter(({ value }) => isMeasureSet(value) && !listed.has(value))
      .map(({ file }) => `src/${file} is in no list in src/testing/measures/by-need/; run pnpm regen`)
    expect(unlisted).toEqual([])
    const misplaced = Object.entries(listedMeasures).flatMap(([need, each]) =>
      Object.keys(each)
        .filter((block) => needOf.get(block) !== need)
        .map((block) => `${block} is measured in src/testing/measures/by-need/${need}.ts`),
    )
    expect(misplaced).toEqual([])
  })

  it("lists every part file in src/parts/list.ts", async () => {
    const listed = new Set<unknown>(parts)
    const unlisted = (await exportsOf([...moduleFiles("./parts/"), ...partFiles]))
      .filter(({ value }) => isPart(value) && !listed.has(value))
      .map(({ file }) => `src/${file} is not in src/parts/list.ts; run pnpm regen`)
    expect(unlisted).toEqual([])
  })

  it("reads every part variables file", () => {
    const files = readdirSync(new URL("../files/variables/by-part/", import.meta.url)).map((file) =>
      file.replace(/\.json$/, ""),
    )
    expect(Object.keys(partVariablesByName).toSorted()).toEqual(files.toSorted())
  })

  it("lists every block fixture file under its block's name", async () => {
    const listed = new Set<unknown>(Object.values(fixtures))
    const names = new Set(definitions.map(({ name }) => name))
    const fixtureFiles = [...moduleFiles("./testing/fixtures/"), ...blockFolderFiles("fixture.ts")]
    const unlisted = (await Promise.all(fixtureFiles.map(exportsIn)))
      .flat()
      .filter(({ value }) => typeof value === "object" && value !== null && !Array.isArray(value) && !listed.has(value))
      .filter(({ value }) => typeof value !== "function")
      .map(({ file }) => `src/${file} is in no list in src/testing/fixtures/by-need/; run pnpm regen`)
    expect(unlisted).toEqual([])
    expect(Object.keys(fixtures).filter((name) => !names.has(name))).toEqual([])
  })

  it.each(Object.entries(listedMeasures))("keeps the %s measures in name order", (_, listed) => {
    const names = Object.keys(listed)
    expect(names).toEqual(inNameOrder(names))
  })
})

import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { loadFontLayout } from "@airdesign/fonts"
import { blocks, styles } from "@airdesign/taste"
import { beforeAll, describe, expect, it } from "vitest"

import { corpus, findingKinds, slideFindings } from "./testing/findings-corpus.js"
import { exceptions } from "./testing/findings-kit.js"

const kinds = findingKinds()
const slides = corpus()

beforeAll(async () => {
  await loadFontLayout()
})

describe("every finding kind faces the corpus", () => {
  it("reads the finding kinds from the Finding type", () => {
    expect(kinds.length).toBeGreaterThan(0)
  })

  it.for(kinds)("finding %s has a faulty slide", (kind) => {
    if (!slides.some(({ finds }) => finds?.includes(kind)))
      throw new Error(`finding ${kind} has no faulty slide in the corpus: add one`)
  })

  it("sweeps the kit in every style", () => {
    const swept = (id: string) => {
      const file = path.join(import.meta.dirname, `findings-kit-${id}.test.ts`)
      return existsSync(file) && readFileSync(file, "utf8").includes(`testKitQuiet("${id}")`)
    }
    expect(
      styles
        .filter(({ id }) => !swept(id))
        .map(({ id }) => `findings-kit-${id}.test.ts must call testKitQuiet("${id}")`),
    ).toEqual([])
  })

  it(`holds ${String(exceptions.length)} kit exceptions, each naming a block, a finding kind and a reason`, () => {
    const names = new Set(blocks().map(({ name }) => name))
    expect(
      exceptions.flatMap(({ block, finds, because }) => [
        ...(names.has(block) ? [] : [`${block}: no kit block has this name`]),
        ...(kinds.includes(finds) ? [] : [`${block}: no finding has the kind ${finds}`]),
        ...((because ?? "").trim() !== "" ? [] : [`${block} ${finds}: say why the finding is right or must wait`]),
      ]),
    ).toEqual([])
  })

  it("names each slide once, and only kinds that exist", () => {
    const names = slides.map(({ name }) => name)
    expect(names.filter((name, at) => names.indexOf(name) !== at)).toEqual([])
    expect(
      slides.flatMap(({ name, file, finds = [] }) =>
        finds
          .filter((kind) => !kinds.includes(kind))
          .map((kind) => `${file}: "${name}" names ${kind}, no finding has it`),
      ),
    ).toEqual([])
  })
})

describe.each(["honest", "faulty"])("%s slides", (sort) => {
  it.for(slides.filter(({ finds }) => (finds === undefined) === (sort === "honest")))(
    "$name",
    { timeout: 60_000 },
    async ({ name, file, page, script, then, finds = [] }) => {
      const heard = await slideFindings(script, "consulting", then, page)
      if ("refused" in heard) throw new Error(`${file}: "${name}" was refused: ${heard.refused}`)
      const said = `${file}: "${name}" got:\n${heard.said.join("\n")}`
      expect(heard.kinds, said).toEqual([...new Set(finds)].sort())
      if (finds.length === 0) expect(heard.clean, said).toBe(true)
    },
  )
})

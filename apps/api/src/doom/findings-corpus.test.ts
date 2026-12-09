import { existsSync } from "node:fs"
import path from "node:path"
import { loadFontLayout } from "@airdesign/fonts"
import { styles } from "@airdesign/taste"
import { beforeAll, describe, expect, it } from "vitest"

import { corpus, findingKinds, slideFindings } from "./testing/findings-corpus.js"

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
    const files = styles.map(({ id }) => `findings-kit-${id}.test.ts`)
    expect(files.filter((file) => !existsSync(path.join(import.meta.dirname, file)))).toEqual([])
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
    async ({ name, file, script, finds = [] }) => {
      const heard = await slideFindings(script)
      if ("refused" in heard) throw new Error(`${file}: "${name}" was refused: ${heard.refused}`)
      const said = `${file}: "${name}" got:\n${heard.said.join("\n")}`
      expect(heard.kinds, said).toEqual([...new Set(finds)].sort())
      if (finds.length === 0) expect(heard.clean, said).toBe(true)
    },
  )
})

import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { isInstanceFault, readDefinition } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { BlockPropertyError } from "../../block-props.js"
import { block, definitionNamed } from "../../catalog/index.js"
import { parts } from "../../parts/index.js"
import { fixtures } from "../../testing/fixtures/index.js"
import { deck } from "../../testing/laid-block.js"
import { propSets } from "../../testing/prop-sets.js"

const blocksDir = fileURLToPath(new URL("../../blocks", import.meta.url))
const files = readdirSync(blocksDir, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith("block.json"))
  .sort()
const known = new Set(parts.map(({ name }) => name))
const definitions = files.map(
  (path) => JSON.parse(readFileSync(`${blocksDir}/${path}`, "utf8")) as { definition: string },
)

const drawnOrRefusedByProp = (name: string, props: unknown): string => {
  try {
    block(name, props, deck)
    return "drawn"
  } catch (error) {
    if (error instanceof BlockPropertyError && error.field !== "block") return "refused"
    throw error
  }
}

describe("every block written as data", () => {
  it("is found", () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it.each(definitions.map((raw) => [raw.definition, raw] as const))("%s reads with the parts taste has", (_, raw) => {
    const read = readDefinition(raw, (name) => (known.has(name) ? () => ({ type: "frame", name }) : undefined))
    expect(isInstanceFault(read) ? read : "read").toBe("read")
  })

  it.each(definitions.map(({ definition }) => definition))("%s draws its sample", (name) => {
    expect(drawnOrRefusedByProp(name, fixtures[name]?.sample ?? {})).toBe("drawn")
  })

  it.each(definitions.map(({ definition }) => definition))(
    "%s draws or refuses a prop for every generated prop set, never failing on its own",
    (name) => {
      const sets = propSets(definitionNamed(name)!.props)
      const outcomes = new Set(sets.map((props) => drawnOrRefusedByProp(name, props)))
      expect([...outcomes].sort()).toEqual(["drawn", "refused"])
    },
  )
})

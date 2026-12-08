import { describe, expect, it } from "vitest"

import shipped from "../files/blocks/names.json" with { type: "json" }
import { definitions } from "./catalog/block-list.js"
import { definitionNamed, isRetired } from "./catalog/block-names.js"

const ledger = "packages/taste/files/blocks/names.json"
const names: Readonly<Record<string, string | null>> = shipped

describe("every block name ever shipped", () => {
  it("lists every block today under its own name", () => {
    const missing = definitions.map(({ name }) => name).filter((name) => names[name] !== name)
    expect(missing, `Run pnpm regen to add "<name>": "<name>" to ${ledger}. A shipped name is never reused.`).toEqual(
      [],
    )
  })

  it("keeps the names in order, so two pull requests that add blocks change different lines", () => {
    const listed = Object.keys(names)
    expect(listed, `Sort the lines of ${ledger} by name`).toEqual(listed.toSorted())
  })

  it.each(Object.entries(names))("%s still resolves", (name, now) => {
    if (now === null) {
      expect(definitionNamed(name), `${name} is retired in ${ledger}, so no block may take its name`).toBeUndefined()
      expect(isRetired(name)).toBe(true)
      return
    }
    expect(
      definitionNamed(name)?.name,
      `${name} must point at a block that exists today. When you rename or delete a block, set "${name}": "<new name>" or "${name}": null in ${ledger}, never remove the line`,
    ).toBe(now)
  })
})

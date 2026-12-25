import { expect, it } from "vitest"

import { BlockPropertyError } from "../tree/index.js"
import { recolouredLooks } from "./layout-looks.js"
import { type Look, looks, samplesOf, type Unit, unitDecks, type UnitKind, units } from "./units.js"

const recoloured = new Set(recolouredLooks.map(({ label }) => label.replace("/", ".")))
const laidOut = looks().filter(({ id, format }) => !recoloured.has(id.slice(0, -format.name.length - 1)))

const refusesFor = (sample: string | undefined, format: string): string | undefined =>
  sample === "poster" && format === "standard" ? "a poster needs a wide slide" : undefined

function refused(unit: Unit, look: Look, sample: string | undefined): boolean {
  try {
    unitDecks(unit, look, sample)
    return false
  } catch (error) {
    if (error instanceof BlockPropertyError) return true
    throw error
  }
}

export function testUnitDrawings(kinds: readonly UnitKind[], shard = 1, of = 1): void {
  const chosen = units()
    .filter(({ kind }) => kinds.includes(kind))
    .filter((_, at) => at % of === shard - 1)
  it.each(chosen.map((unit) => [unit.id, unit] as const))(
    "%s draws in every sample, in every style's spacing and every text size, or refuses for a named reason",
    { timeout: 60_000 },
    (_, unit) => {
      const wrong: string[] = []
      for (const look of laidOut)
        for (const sample of samplesOf(unit))
          if (refused(unit, look, sample) && refusesFor(sample, look.format.name) === undefined)
            wrong.push(`${look.id}${sample === undefined ? "" : `--${sample}`} refused`)
      expect(wrong).toEqual([])
    },
  )
}

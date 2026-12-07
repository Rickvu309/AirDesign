import { expect, it } from "vitest"

import { drawUnit, looks, samplesOf, type UnitKind, units } from "./units.js"

const refusesFor = (sample: string | undefined, format: string): string | undefined =>
  sample === "poster" && format === "standard" ? "a poster needs a wide slide" : undefined

export function testUnitDrawings(kinds: readonly UnitKind[], shard = 1, of = 1): void {
  const chosen = units()
    .filter(({ kind }) => kinds.includes(kind))
    .filter((_, at) => at % of === shard - 1)
  it.each(chosen.map((unit) => [unit.id, unit] as const))(
    "%s draws in every look and sample, or refuses for a named reason",
    { timeout: 60_000 },
    (_, unit) => {
      const wrong: string[] = []
      for (const look of looks())
        for (const sample of samplesOf(unit)) {
          const { data } = drawUnit(unit, look, sample)
          const where = `${look.id}${sample === undefined ? "" : `--${sample}`}`
          const refused = (data as { readonly refused?: unknown }).refused !== undefined
          const reason = refusesFor(sample, look.format.name)
          if (refused && reason === undefined) wrong.push(`${where} refused`)
        }
      expect(wrong).toEqual([])
    },
  )
}

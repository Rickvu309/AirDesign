import { BlockPropertyError, choice, type Row } from "../../tree/index.js"
import { fixedFacts } from "../../tree/index.js"
import { digitsOf, ordered, shown } from "../charts/index.js"

export const partOrder = choice(["ranked", "given"], "ranked")

export type Part = {
  readonly name: string
  readonly share: number
  readonly printed: string
  readonly from: number
  readonly to: number
}

type Whole = { readonly parts: readonly Part[]; readonly note: string }

export function wholeOf(
  block: string,
  rows: readonly Row[],
  { most, order, other = "" }: { readonly most?: number; readonly order: "ranked" | "given"; readonly other?: string },
): Whole {
  if (rows.length < 2 || (most !== undefined && rows.length > most))
    throw new BlockPropertyError(
      "parts",
      `${block}: give ${most === undefined ? "2 or more" : `2 to ${String(most)}`} parts; ${rows.length < 2 ? "one part against the rest is a share-box" : other}`,
    )
  if (rows.some(([, value]) => value === null || value <= 0 || value > fixedFacts.percentPerWhole))
    throw new BlockPropertyError(
      "parts",
      `${block}: give each part a share above 0 and at most 100; name an unknown share "Not stated" so the whole stays whole`,
    )
  const shares = rows.map(([, value]) => value!)
  const total = shares.reduce((sum, value) => sum + value, 0)
  if (Math.abs(total - fixedFacts.percentPerWhole) > fixedFacts.shareTotalTolerance)
    throw new BlockPropertyError(
      "parts",
      `${block}: the shares add up to ${shown(total, digitsOf(shares), "%")}, not 100%. Add the missing parts, or a "Not stated" part; rates and answers that can fall in more than one part go to a bar block`,
    )
  const digits = digitsOf(shares)
  let start = 0
  const parts = ordered(rows, order).map(([name, value]) => {
    const share = value! / total
    const part = { name, share, printed: shown(value!, digits, "%"), from: start, to: Math.min(1, start + share) }
    start += share
    return part
  })
  const sum = shown(total, digits, "%")
  return {
    parts,
    note: sum === shown(fixedFacts.percentPerWhole, digits, "%") ? "" : `Shares add up to ${sum} because of rounding.`,
  }
}

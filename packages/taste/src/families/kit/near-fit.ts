import { numberVariable, type Variables } from "@airdesign/doom"
import { counts } from "../../tree/index.js"
import { fixedFacts } from "../../tree/index.js"

export type Spacing = Readonly<Record<string, `{${string}}`>>

const { within, steps } = counts({ within: 6, steps: 5 })

export function nearMissHeight(fault: string): boolean {
  const [, need, holds] = /(?<!\d)(\d+) px of height and .*?holds (\d+) px/u.exec(fault) ?? []
  if (need === undefined) return false
  return ((Number(need) - Number(holds)) * fixedFacts.percentPerWhole) / Number(holds) <= within
}

export function squeezed(variables: Variables, spacing: Spacing, by: number): Readonly<Record<string, number>> {
  const tight: Record<string, number> = {}
  for (const [knob, floor] of Object.entries(spacing)) {
    const least = numberVariable(variables, floor.slice(1, -1))
    const value = numberVariable(variables, knob)
    tight[knob] = Math.round(Math.min(value, least + (value - least) * by))
  }
  return tight
}

export function nearFit<T>(fault: string, attempt: (by: number) => T | undefined): T | undefined {
  if (!nearMissHeight(fault)) return undefined
  const tightest = attempt(0)
  if (tightest === undefined) return undefined
  for (let step = steps - 1; step > 0; step -= 1) {
    const tried = attempt(step / steps)
    if (tried !== undefined) return tried
  }
  return tightest
}

import { fixtureField } from "../fixtures/index.js"

export const planDeviations: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.entries(
  fixtureField("deviations"),
).reduce<Record<string, Record<string, string>>>((byPart, [block, deviations]) => {
  for (const [part, reason] of Object.entries(deviations)) byPart[part] = { ...byPart[part], [block]: reason }
  return byPart
}, {})

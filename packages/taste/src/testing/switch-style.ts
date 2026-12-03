import * as doom from "@airdesign/doom"

import { placementRules, startRules, variablesOf } from "../index.js"

export const switchStyle = (before: doom.Doom, theme: doom.Theme) => switchVariables(before, { op: "variables", theme })

export function switchVariables(before: doom.Doom, intent: Extract<doom.Intent, { op: "variables" }>) {
  const measure = doom.measureWith({})
  let minted = 0
  const compiled = doom.intentWrites(before, [intent], {
    mint: () => doom.nodeId(`switched:${String(++minted)}`),
    placement: placementRules,
    starts: startRules,
    measure,
  })
  if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
  const switched = doom.land(before, compiled.writes, {
    author: { kind: "person", id: "test" },
    once: "switch-style",
    starts: startRules,
    measure,
    variables: variablesOf,
  })
  if (doom.isRefusal(switched)) throw new Error(JSON.stringify(switched))
  return switched
}

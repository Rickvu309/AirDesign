import * as doom from "@airdesign/doom"

import { placementRules, startRules, variablesOf } from "../index.js"

export function switchStyle(before: doom.Doom, theme: doom.Theme) {
  const measure = doom.measureWith({})
  let minted = 0
  const compiled = doom.intentWrites(before, [{ op: "variables", theme }], {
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

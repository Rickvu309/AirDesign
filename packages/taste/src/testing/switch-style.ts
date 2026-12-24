import * as doom from "@airdesign/doom"

import { placementRules, startRules } from "../index.js"

export const switchStyle = (before: doom.Doom, theme: doom.Theme) => switchVariables(before, { op: "variables", theme })

export function switchVariables(
  before: doom.Doom,
  { size, ...asked }: Extract<doom.Intent, { op: "variables" }>,
  placement = placementRules,
) {
  const measure = doom.measureWith({})
  let minted = 0
  const session = doom.intentSession(before, {
    author: { kind: "person", id: "test" },
    once: `switch-style-${String(before.rev)}`,
    mint: () => doom.nodeId(`switch${String(before.rev)}:${String(++minted)}`),
    placement,
    starts: startRules,
    measure,
  })
  const intent = size === undefined ? asked : { ...asked, size: { w: size.w, h: size.h } }
  const stepped = session.step(intent, false).next()
  if (!stepped.done || doom.isRefusal(stepped.value)) throw new Error(JSON.stringify(stepped))
  const switched = session.finish()
  if (doom.isRefusal(switched)) throw new Error(JSON.stringify(switched))
  return switched
}

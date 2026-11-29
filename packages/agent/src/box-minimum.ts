import * as doom from "@airdesign/doom"

import { refused, type Answer } from "./answer.js"

type Size = { readonly w?: number; readonly h?: number }

const sides = [
  { side: "w", limit: "minW", word: "wide" },
  { side: "h", limit: "minH", word: "tall" },
] as const

export function belowMinimum(
  name: string,
  sizing: doom.Props["sizing"] | undefined,
  box: Size = {},
): Answer | undefined {
  for (const { side, limit, word } of sides) {
    const least = sizing?.[limit]
    const given = box[side]
    if (least !== undefined && given !== undefined && given < least)
      return refused("field", {
        field: `box.${side}`,
        note: `${name} is at least ${String(least)} px ${word}. Give box.${side} of ${String(least)} or more.`,
      })
  }
  return undefined
}

export function resizedBelowMinimum(view: doom.Doom, intent: doom.Intent): Answer | undefined {
  if ((intent.op !== "update" && intent.op !== "move") || intent.box === undefined) return undefined
  const targets: readonly string[] = intent.op === "update" ? [intent.target] : intent.targets
  for (const id of targets) {
    const node = view.nodes.get(id as doom.NodeId)
    if (node === undefined) continue
    const name = doom.propOf(node, "origin")?.block ?? doom.propOf(node, "name") ?? node.id
    const short = belowMinimum(name, doom.propOf(node, "sizing"), intent.box)
    if (short !== undefined) return short
  }
  return undefined
}

import * as doom from "@airdesign/doom"
import { blocks } from "@airdesign/taste"

import { refused, type Answer } from "./answer.js"

type Size = { readonly w?: number; readonly h?: number }

const sides = [
  { side: "w", limit: "minW", word: "wide" },
  { side: "h", limit: "minH", word: "tall" },
] as const

function narrowerLayout(block: string | undefined, least: number): string {
  const smallest = blocks().find(({ name }) => name === block)?.minimum.w
  return smallest === undefined || smallest >= least
    ? ""
    : ` To go narrower, place a new ${String(block)} in a box down to ${String(smallest)} px wide, which draws its narrower layout.`
}

export function belowMinimum(
  name: string,
  sizing: doom.Props["sizing"] | undefined,
  box: Size = {},
  block?: string,
): Answer | undefined {
  for (const { side, limit, word } of sides) {
    const least = sizing?.[limit]
    const given = box[side]
    if (least !== undefined && given !== undefined && given < least)
      return refused("field", {
        field: `box.${side}`,
        note: `${name} is at least ${String(least)} px ${word}. Give box.${side} of ${String(least)} or more.${side === "w" ? narrowerLayout(block, least) : ""}`,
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
    const block = doom.propOf(node, "origin")?.block
    const name = block ?? doom.propOf(node, "name") ?? node.id
    const short = belowMinimum(name, doom.propOf(node, "sizing"), intent.box, block)
    if (short !== undefined) return short
  }
  return undefined
}

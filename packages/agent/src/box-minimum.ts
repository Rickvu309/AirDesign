import * as doom from "@airdesign/doom"
import { blocks, variablesOf } from "@airdesign/taste"

import { refused, type Answer } from "./answer.js"

type Size = { readonly w?: number; readonly h?: number }

const sides = [
  { side: "w", limit: "minW", word: "wide" },
  { side: "h", limit: "minH", word: "tall" },
] as const

function narrowerLayout(block: string, least: number, variables: doom.Variables): string {
  const listed = blocks(variables).find(({ name }) => name === block)
  const smallest = listed !== undefined && listed.forms.length > 1 ? listed.minimum.w : undefined
  return smallest === undefined || smallest >= least
    ? ""
    : ` To go narrower, place a new ${String(block)} in a box down to ${String(smallest)} px wide, which draws its narrower layout.`
}

export function belowMinimum(
  name: string,
  sizing: doom.Props["sizing"] | undefined,
  box: Size = {},
  layout?: { readonly block: string; readonly variables: doom.Variables },
): Answer | undefined {
  for (const { side, limit, word } of sides) {
    const least = sizing?.[limit]
    const given = box[side]
    if (least !== undefined && given !== undefined && given < least)
      return refused("field", {
        field: `box.${side}`,
        note: `${name} is at least ${String(least)} px ${word}. Give box.${side} of ${String(least)} or more.${side === "w" && layout !== undefined ? narrowerLayout(layout.block, least, layout.variables) : ""}`,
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
    const { theme, size } = doom.deckOf(view)
    const layout = block === undefined ? undefined : { block, variables: variablesOf(theme, size) }
    const short = belowMinimum(name, doom.propOf(node, "sizing"), intent.box, layout)
    if (short !== undefined) return short
  }
  return undefined
}

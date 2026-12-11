import * as doom from "@airdesign/doom"
import { blockOf, numbersApart, propsAt, staleNumbers } from "@airdesign/taste"
import { blockRoots } from "./blocks.js"

export type NumbersOff = {
  readonly off?: string
  readonly kind?: "drawn" | "unnamed"
  readonly typed: number
}

export function numbersOff(fold: doom.Doom): NumbersOff {
  const stale = staleNumbers(
    fold,
    doom.slidesOf(fold).map(({ id }) => id),
  )
  const named = new Set([...stale.found.map(({ node }) => node), ...stale.unchecked])
  let kept = 0
  for (const root of blockRoots(fold)) {
    const origin = doom.propOf(fold.nodes.get(root), "origin")!
    if (blockOf(origin.block) === undefined) continue
    const props = propsAt(origin)
    const drawn = new Map<string, string[]>()
    for (const node of doom.descendantsOf(fold, root)) {
      const text = doom.propOf(node, "text")
      const name = doom.propOf(node, "name")
      if (text === undefined || name === undefined) continue
      const marked = Object.keys(doom.propOf(node, "hand") ?? {}).some((field) => field.startsWith("text"))
      if (!marked) {
        drawn.set(name, [...(drawn.get(name) ?? []), text.chars])
        continue
      }
      kept += 1
      const [apart] = !named.has(node.id) ? numbersApart(props, new Map([[name, [text.chars]]])) : []
      if (apart !== undefined)
        return {
          off: `${root} (${origin.block}): ${apart}, kept by hand and not named stale-number`,
          kind: "unnamed",
          typed: kept,
        }
    }
    const [off] = numbersApart(props, drawn)
    if (off !== undefined) return { off: `${root} (${origin.block}): ${off}`, kind: "drawn", typed: kept }
  }
  return { typed: kept }
}

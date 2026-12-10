import { readStoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { BlockPropertyError, picturesOf } from "@airdesign/taste"

import { refused } from "./answer.js"
import { pictureProblem, storedAssets } from "./named-image.js"
import type { OperationContext } from "./operation.js"

export const roomOf = ({ w, h }: Partial<doom.Props["box"]> = {}) => ({
  ...(w === undefined ? {} : { w }),
  ...(h === undefined ? {} : { h }),
})

const undrawable =
  "these values cannot be drawn. If a figure or running total passes ±1e15, use a larger unit, such as trillions. Give each series at least one value, and parts that add to more than zero."

export function expanded<T>(
  at: OperationContext,
  field: "block" | "props",
  block: string,
  expand: (deck: ReturnType<typeof doom.deckOf>) => T,
): T {
  try {
    return expand(doom.deckOf(at.view))
  } catch (error) {
    if (error instanceof doom.TreeRefused)
      return at.refuse(refused("field", { field, note: `${block}: ${undrawable}` }))
    if (!(error instanceof BlockPropertyError)) throw error
    return at.refuse(refused("field", { field: error.field, note: error.message }))
  }
}

export async function blockPictures(at: OperationContext, name: unknown, raw: unknown) {
  const { named } = picturesOf(name, raw)
  if (!at.fetches || named.length === 0) return raw
  const outside = named.filter(({ name: picture }) => readStoredPicture(picture) === undefined)
  const found = await at.images(
    named.map((each) => each.name),
    (outside[0] ?? named[0]!).field,
  )
  for (const { name: address, field } of named) {
    const problem = pictureProblem(address, field, found)
    if (problem !== undefined) at.refuse(problem)
  }
  return picturesOf(name, raw, storedAssets(found)).props
}

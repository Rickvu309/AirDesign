import { readStoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import {
  BlockPropertyError,
  keepStoredMesh,
  picturesOf,
  rebuildOf,
  storedMeshesIn,
  storeModels,
} from "@airdesign/taste"

import { refused } from "./answer.js"
import { redrawRoom } from "./block-free-box.js"
import { blockIconRefusal } from "./icon-names.js"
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

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

async function blockModels(at: OperationContext, name: unknown, raw: unknown): Promise<unknown> {
  const models = at.models
  if (name !== "figure" || models === undefined || !isRecord(raw)) return raw
  const named = storedMeshesIn(raw.parts)
  const held = named.length === 0 ? new Map() : await models.read([...new Set(named.map(({ sha256 }) => sha256))])
  for (const [sha256, bytes] of held) keepStoredMesh(sha256, bytes)
  const lost = named.find(({ sha256 }) => !held.has(sha256))
  if (lost !== undefined)
    at.refuse(
      refused("field", {
        field: "parts",
        note: `figure: ${lost.name}: this deck holds no stored model ${lost.sha256.slice(0, 8)}. Copy the parts of a figure in this deck, or give the mesh as data from importModel`,
      }),
    )
  return storeModels(raw, models.keep)
}

export async function blockPictures(at: OperationContext, name: unknown, given: unknown) {
  const raw = await blockModels(at, name, given)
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

export async function redrawBlock(at: OperationContext, node: doom.Node, given: unknown, asked: unknown = given) {
  const origin = doom.propOf(node, "origin")!
  const { room, top } = redrawRoom(at.view, node)
  const { base, next } = expanded(at, "props", origin.block, ({ theme, size, values }) => {
    try {
      return rebuildOf(origin, given, { theme, size, values, room, ...(top ? { top } : {}) })
    } catch (error) {
      if (!(error instanceof BlockPropertyError) || error.wider === undefined || error.wider <= (room.w ?? 0))
        throw error
      const widen = `update({ target: "${node.id}", box: { w: ${String(error.wider)} } })`
      throw new BlockPropertyError(error.field, `${error.message} Widen it first, in the same script: ${widen}`)
    }
  })
  const unknownIcon = blockIconRefusal(next, asked, ["props"])
  if (unknownIcon !== undefined) return at.refuse(unknownIcon)
  await at.step({ op: "rebuild", target: node.id, base, next })
}

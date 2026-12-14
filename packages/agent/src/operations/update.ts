import * as doom from "@airdesign/doom"
import { BlockPropertyError, nearestOf, rebuildOf } from "@airdesign/taste"

import { refused } from "../answer.js"
import { blockPictures, expanded } from "../block-edit.js"
import { redrawRoom } from "../block-free-box.js"
import { blockIconRefusal } from "../icon-names.js"
import { release } from "../block-release.js"
import { deckRedraw, drawnFromDeck } from "../deck-redraw.js"
import { type OperationContext, defineOperation } from "../operation.js"

const looks: readonly string[] = doom.lookNames
const givenAsObject = 'Give props as an object of the block\'s props, such as { title: "Q4" }.'

export const update = defineOperation({
  name: "update",
  fields: ["target", "props", "release", ...looks],
  writes: true,
  example: 'update({ target: get({ target: slide }).children[0], text: "Revenue grew 12%" })',
  run: async (at, fields) => {
    if (Object.hasOwn(fields, "release")) {
      const { target, release: asked, ...rest } = fields
      const extra = Object.keys(rest)[0]
      if (extra !== undefined)
        return at.refuse(refused("field", { field: extra, note: `Send release in an update of its own.` }))
      return release(at, target, asked)
    }
    if (!Object.hasOwn(fields, "props")) {
      await at.edit({ ...fields, op: "update" })
      return
    }
    const { target, props, ...look } = fields
    const extra = Object.keys(look)[0]
    if (extra !== undefined)
      return at.refuse(refused("field", { field: extra, note: `Set ${extra} in a separate update from props.` }))
    const node = at.node(target, "target")
    const origin = doom.propOf(node, "origin")
    if (origin === undefined) return at.refuse(refused("field", { field: "target", note: notABlock(at, node) }))
    if (drawnFromDeck(origin)) {
      if (typeof props !== "object" || props === null || Array.isArray(props))
        return at.refuse(refused("field", { field: "props", note: givenAsObject }))
      const redraw = deckRedraw(at.view, origin, props)
      if ("note" in redraw) return at.refuse(refused("field", { field: "target", note: redraw.note }))
      await at.step({ op: "rebuild", target: node.id, base: redraw.base, next: redraw.next })
      return
    }
    const near = nearestOf(origin.block, props)
    const given = await blockPictures(at, origin.block, near.props)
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
    const unknownIcon = blockIconRefusal(next, props, ["props"])
    if (unknownIcon !== undefined) return at.refuse(unknownIcon)
    await at.step({ op: "rebuild", target: node.id, base, next })
    at.swapped(near.notes)
  },
})

function notABlock(at: OperationContext, node: doom.Node): string {
  const above = (each: doom.Node) => {
    const parent = doom.parentOf(each)?.id
    return parent === undefined ? undefined : at.view.nodes.get(parent)
  }
  for (let holder = above(node); holder !== undefined; holder = above(holder)) {
    const origin = doom.propOf(holder, "origin")
    if (origin !== undefined)
      return `Choose a block to update its props. This layer is inside the ${origin.block} ${holder.id}: update that block's props.`
  }
  return at.detached(node.id)
}

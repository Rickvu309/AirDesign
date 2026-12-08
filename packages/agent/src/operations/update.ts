import * as doom from "@airdesign/doom"
import { rebuildOf } from "@airdesign/taste"

import { refused } from "../answer.js"
import { blockPictures, expanded, roomOf } from "../block-edit.js"
import { blockIconRefusal } from "../icon-names.js"
import { defineOperation } from "../operation.js"

const detachedNote =
  "Choose a block to update its props. This layer is not one, or an edit to a layer inside it detached it."

const looks: readonly string[] = doom.lookNames

export const update = defineOperation({
  name: "update",
  fields: ["target", "props", ...looks],
  writes: true,
  example: 'update({ target: get({ target: slide }).children[0], text: "Revenue grew 12%" })',
  run: async (at, fields) => {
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
    if (origin === undefined) return at.refuse(refused("field", { field: "target", note: detachedNote }))
    const given = await blockPictures(at, origin.block, props)
    const { base, next } = expanded(at, "props", origin.block, ({ theme, size }) =>
      rebuildOf(origin, given, { theme, size, room: roomOf(doom.propOf(node, "box")) }),
    )
    const unknownIcon = blockIconRefusal(next, props, ["props"])
    if (unknownIcon !== undefined) return at.refuse(unknownIcon)
    await at.step({ op: "rebuild", target: node.id, base, next })
  },
})

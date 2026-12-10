import { applyEdit } from "./apply-edit.js"
import { blockRead } from "./link-back.js"
import { parentOf } from "../model/index.js"
import { rev } from "../model/index.js"
import { parentLanding } from "../model/index.js"
import { isRefusal } from "../model/index.js"
import type { Edit, Doom } from "../model/index.js"

export function onTop(view: Doom, edit: Edit): Edit {
  return {
    ...edit,
    writes: edit.writes.map((sent) => {
      const { base: sentBase, ...write } = sent
      const was = view.revs.get(write.node)?.get(write.prop)
      if (was === undefined) return write
      const deleted = parentOf(view.nodes.get(sent.node)) === null
      if (sent.prop === "parent" && deleted && sentBase === undefined) return write
      if (sent.prop === "parent" && deleted && parentLanding(view, edit.writes, sent) !== "restore") return sent
      return blockRead(view, { ...write, base: was })
    }),
  }
}

export function viewOf(server: Doom, pending: readonly Edit[]): Doom {
  let view = server
  for (const edit of pending) {
    const next = applyEdit(view, { ...onTop(view, edit), rev: rev(view.rev + 1) })
    if (!isRefusal(next)) view = next
  }
  return view
}

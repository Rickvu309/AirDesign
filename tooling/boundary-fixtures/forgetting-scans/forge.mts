import type * as Kinds from "../../../packages/doom/src/model/cell-kinds.js"
import type { PropName, WriteKey } from "../../../packages/doom/src/model/props.js"

declare const { cellOf, keptByHand, unclassified }: typeof Kinds
type Cell = Kinds.Cell
declare const write: { readonly prop: WriteKey }
declare const revs: ReadonlyMap<WriteKey, number>
declare const stormKey: string
const cell = cellOf(write.prop)
if (cell.kind === "field") keptByHand(cell.prop, true)
keptByHand("fills", false)

keptByHand(write.prop, true)
;[...revs.keys()].some((key) => !keptByHand(key, true))
keptByHand(stormKey, false)
keptByHand("bound", false)
keptByHand("hand.fills", false)
keptByHand("values.color.brand", false)
keptByHand("origin", true)
const handEdits = { text: "kept", fills: "kept" } as const satisfies { readonly [P in PropName]: string }
function detaches(each: Cell): boolean {
  switch (each.kind) {
    case "field":
      return !keptByHand(each.prop, false)
    case "parent":
    case "link":
    case "binding":
      return true
    case "type":
    case "value":
    case "definition":
    case "film":
    case "theme":
    case "whole":
      return false
    default:
      return unclassified(each)
  }
}
export { detaches, handEdits }

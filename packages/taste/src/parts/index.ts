import { checkLayout } from "../block-tree.js"
import { partKits } from "./kit.js"
import { directNameWidth, legendNames, seriesKeyEntryWidth } from "./legend.js"
import { parts } from "./list.js"

export { parts }

export const kitFor = partKits({
  parts,
  namesForLegend: legendNames,
  nameWidth: directNameWidth,
  keyEntryWidth: seriesKeyEntryWidth,
  checkLayout,
})

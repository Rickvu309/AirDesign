import { checkLayout } from "../tree/index.js"
import { partKits } from "./kit.js"
import { directNameWidth, legendNames, seriesKeyEntryWidth } from "./legend/part.js"
import { parts } from "./list.js"

export const kitFor = partKits({
  parts,
  namesForLegend: legendNames,
  nameWidth: directNameWidth,
  keyEntryWidth: seriesKeyEntryWidth,
  checkLayout,
})

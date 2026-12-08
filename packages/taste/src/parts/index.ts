import { checkLayout } from "../block-tree.js"
import { partKits } from "./kit.js"
import { directNameWidth, legendNames, seriesKeyEntryWidth } from "./legend/part.js"
import { parts } from "./list.js"

export { parts }

export const kitFor = partKits({
  parts,
  namesForLegend: legendNames,
  nameWidth: directNameWidth,
  keyEntryWidth: seriesKeyEntryWidth,
  checkLayout,
})
export { messageKinds } from "./arrow/part.js"
export { avatarSizes, initialsOf } from "./avatar/part.js"
export { directions } from "./delta/part.js"
export { devices } from "./device-frame/part.js"
export { equationTerms } from "./equation/part.js"
export { iconSizes } from "./icon-badge/part.js"
export { type LegendAnchor, type LegendEntry } from "./legend/part.js"
export { markShare } from "./logo/part.js"
export { reached } from "./milestone/part.js"
export { flowTones, lightNode } from "./node/part.js"
export { signs } from "./operator/part.js"
export { maskShapes } from "./picture-mask/part.js"
export { ratingLevels } from "./rating/part.js"
export { shades } from "./segment/part.js"
export { numberedSliceSeries, wedge } from "./slice/part.js"
export { type StateSide, stateSides } from "./state-transition/part.js"
export { type states, type stepStates } from "./status-mark/part.js"
export { answers } from "./tick-box/part.js"
export { type ends, type tips } from "./uml-end/part.js"

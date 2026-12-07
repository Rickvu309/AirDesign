import { avatarSpecimens } from "./judge-avatar-specimens.mjs"
import { branchSpecimens } from "./judge-branch-specimens.mjs"
import { flowArrowSpecimens } from "./judge-flow-arrow-specimens.mjs"
import { leaderLineSpecimens, bigNumberSpecimens, lineSpecimens, statusMarkSpecimens } from "./judge-part-specimens.mjs"
import { titledBoxSpecimens } from "./judge-titled-box-specimens.mjs"
import { nodeSpecimens } from "./judge-node-specimens.mjs"
import { cardSpecimens } from "./judge-card-specimens.mjs"
import { ruleSpecimens } from "./judge-rule-specimens.mjs"
import { tileSpecimens } from "./judge-tile-specimens.mjs"
import { pointSpecimens } from "./judge-point-specimens.mjs"
import { axisSpecimens } from "./judge-axis-specimens.mjs"
import { gridlineSpecimens } from "./judge-gridline-specimens.mjs"
import { valueAxisSpecimens } from "./judge-value-axis-specimens.mjs"

import { bubbleSpecimens } from "./judge-bubble-specimens.mjs"
import { calloutSpecimens } from "./judge-callout-specimens.mjs"
import { chevronSpecimens } from "./judge-chevron-specimens.mjs"
import { connectorSpecimens } from "./judge-connector-specimens.mjs"
import { cycleArcSpecimens } from "./judge-cycle-arc-specimens.mjs"
import { deltaSpecimens } from "./judge-delta-specimens.mjs"
import { quoteSpecimens } from "./judge-quote-specimens.mjs"
import { ratingSpecimens } from "./judge-rating-specimens.mjs"
import { tierSpecimens } from "./judge-tier-specimens.mjs"
import { kickerSpecimens } from "./judge-kicker-specimens.mjs"
import { heatCellSpecimens } from "./judge-heat-cell-specimens.mjs"
import { cellSpecimens } from "./judge-cell-specimens.mjs"
import { mapPinSpecimens } from "./judge-map-pin-specimens.mjs"
import { milestoneSpecimens } from "./judge-milestone-specimens.mjs"
import { regionSpecimens } from "./judge-region-specimens.mjs"
import { setSpecimens } from "./judge-set-specimens.mjs"
import { operatorSpecimens } from "./judge-operator-specimens.mjs"
import { trackSpecimens } from "./judge-track-specimens.mjs"
import { codeMarkSpecimens, codeSnippetSpecimens } from "./judge-code-specimens.mjs"
import { keyValueSpecimens } from "./judge-key-value-specimens.mjs"
import { definitionSpecimens } from "./judge-definition-specimens.mjs"
import { equationSpecimens } from "./judge-equation-specimens.mjs"
import { progressBarSpecimens } from "./judge-progress-bar-specimens.mjs"
import { whiskerSpecimens } from "./judge-whisker-specimens.mjs"
import { logoSpecimens } from "./judge-logo-specimens.mjs"
import { iconBadgeSpecimens } from "./judge-icon-badge-specimens.mjs"
import { tickSpecimens } from "./judge-tick-specimens.mjs"
import { tickBoxSpecimens } from "./judge-tick-box-specimens.mjs"
import { swimlaneSpecimens } from "./judge-swimlane-specimens.mjs"
import { colorScaleSpecimens } from "./judge-color-scale-specimens.mjs"
import { swatchSpecimens } from "./judge-swatch-specimens.mjs"
import { stepLineSpecimens } from "./judge-step-line-specimens.mjs"
import { sliceSpecimens } from "./judge-slice-specimens.mjs"
import { rangeBarSpecimens } from "./judge-range-bar-specimens.mjs"
import { referenceLineSpecimens } from "./judge-reference-line-specimens.mjs"
import { sparklineSpecimens } from "./judge-sparkline-specimens.mjs"
import { areaSpecimens } from "./judge-area-specimens.mjs"
import { targetMarkSpecimens } from "./judge-target-mark-specimens.mjs"
import { boundarySpecimens } from "./judge-boundary-specimens.mjs"
import { thresholdLabelSpecimens } from "./judge-threshold-label-specimens.mjs"
import { labelSpecimens } from "./judge-label-specimens.mjs"
import { segmentSpecimens } from "./judge-segment-specimens.mjs"
import { timeAxisSpecimens } from "./judge-time-axis-specimens.mjs"
import { sourceLineSpecimens } from "./judge-source-line-specimens.mjs"
import { rowSpecimens } from "./judge-row-specimens.mjs"
import { headerSpecimens } from "./judge-header-specimens.mjs"
import { headerRowSpecimens } from "./judge-header-row-specimens.mjs"
import { legendSpecimens } from "./judge-legend-specimens.mjs"
import { barSpecimens } from "./judge-bar-specimens.mjs"
import { arrowSpecimens } from "./judge-arrow-specimens.mjs"
import { pictureMaskSpecimens } from "./judge-picture-mask-specimens.mjs"
import { panelSpecimens } from "./judge-panel-specimens.mjs"
import { deviceFrameSpecimens } from "./judge-device-frame-specimens.mjs"
import { highlightSpecimens } from "./judge-highlight-specimens.mjs"

import {
  captionSpecimens,
  valueLabelSpecimens,
  listItemSpecimens,
  noteSpecimens,
  markerNumberSpecimens,
  tagSpecimens,
} from "./judge-basic-specimens.mjs"

export const specimenRegistry = {
  gridline: gridlineSpecimens,
  area: areaSpecimens,
  "time-axis": timeAxisSpecimens,
  "source-line": sourceLineSpecimens,
  arrow: arrowSpecimens,
  panel: panelSpecimens,
  "device-frame": deviceFrameSpecimens,
  highlight: highlightSpecimens,
  axis: axisSpecimens,
  "flow-arrow": flowArrowSpecimens,
  chevron: chevronSpecimens,
  connector: connectorSpecimens,
  "cycle-arc": cycleArcSpecimens,
  bar: barSpecimens,
  bubble: bubbleSpecimens,
  line: lineSpecimens,
  legend: legendSpecimens,
  "leader-line": leaderLineSpecimens,
  milestone: milestoneSpecimens,
  branch: branchSpecimens,
  caption: captionSpecimens,
  kicker: kickerSpecimens,
  "value-label": valueLabelSpecimens,
  "list-item": listItemSpecimens,
  note: noteSpecimens,
  point: pointSpecimens,
  "picture-mask": pictureMaskSpecimens,
  "big-number": bigNumberSpecimens,
  "marker-number": markerNumberSpecimens,
  tick: tickSpecimens,
  "tick-box": tickBoxSpecimens,
  "titled-box": titledBoxSpecimens,
  tag: tagSpecimens,
  node: nodeSpecimens,
  card: cardSpecimens,
  rule: ruleSpecimens,
  avatar: (kit, { sampleOf }) => avatarSpecimens(kit, sampleOf("customer-quote")),
  "status-mark": statusMarkSpecimens,
  rating: ratingSpecimens,
  delta: deltaSpecimens,
  track: trackSpecimens,
  callout: calloutSpecimens,
  "heat-cell": heatCellSpecimens,
  "map-pin": mapPinSpecimens,
  region: regionSpecimens,
  "icon-badge": iconBadgeSpecimens,
  "color-scale": colorScaleSpecimens,
  operator: operatorSpecimens,
  quote: quoteSpecimens,
  "code-mark": codeMarkSpecimens,
  "code-snippet": codeSnippetSpecimens,
  "key-value": keyValueSpecimens,
  definition: definitionSpecimens,
  equation: equationSpecimens,
  "progress-bar": progressBarSpecimens,
  whisker: whiskerSpecimens,
  "target-mark": targetMarkSpecimens,
  "threshold-label": thresholdLabelSpecimens,
  label: labelSpecimens,
  logo: logoSpecimens,
  swimlane: swimlaneSpecimens,
  swatch: swatchSpecimens,
  "step-line": stepLineSpecimens,
  "value-axis": valueAxisSpecimens,
  slice: sliceSpecimens,
  "range-bar": rangeBarSpecimens,
  "reference-line": referenceLineSpecimens,
  segment: segmentSpecimens,
  row: rowSpecimens,
  sparkline: sparklineSpecimens,
  boundary: boundarySpecimens,
  tier: tierSpecimens,
  header: headerSpecimens,
  "header-row": headerRowSpecimens,
  cell: cellSpecimens,
  tile: tileSpecimens,
  set: setSpecimens,
}

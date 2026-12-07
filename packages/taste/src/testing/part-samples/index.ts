import { sampleOf } from "../samples.js"
import { areaSpecimens } from "./area.js"
import { arrowSpecimens } from "./arrow.js"
import { avatarSpecimens } from "./avatar.js"
import { axisSpecimens } from "./axis.js"
import { barSpecimens } from "./bar.js"
import { bigNumberSpecimens, leaderLineSpecimens, lineSpecimens, statusMarkSpecimens } from "./text-parts.js"
import { boundarySpecimens } from "./boundary.js"
import { branchSpecimens } from "./branch.js"
import { bubbleSpecimens } from "./bubble.js"
import { calloutSpecimens } from "./callout.js"
import {
  captionSpecimens,
  listItemSpecimens,
  markerNumberSpecimens,
  noteSpecimens,
  tagSpecimens,
  valueLabelSpecimens,
} from "./basic.js"
import { cardSpecimens } from "./card.js"
import { cellSpecimens } from "./cell.js"
import { chevronSpecimens } from "./chevron.js"
import { codeMarkSpecimens, codeSnippetSpecimens } from "./code.js"
import { colorScaleSpecimens } from "./color-scale.js"
import { connectorSpecimens } from "./connector.js"
import { cycleArcSpecimens } from "./cycle-arc.js"
import { definitionSpecimens } from "./definition.js"
import { deltaSpecimens } from "./delta.js"
import { deviceFrameSpecimens } from "./device-frame.js"
import { equationSpecimens } from "./equation.js"
import { flowArrowSpecimens } from "./flow-arrow.js"
import { gridlineSpecimens } from "./gridline.js"
import { headerRowSpecimens } from "./header-row.js"
import { headerSpecimens } from "./header.js"
import { heatCellSpecimens } from "./heat-cell.js"
import { highlightSpecimens } from "./highlight.js"
import { iconBadgeSpecimens } from "./icon-badge.js"
import { keyValueSpecimens } from "./key-value.js"
import { kickerSpecimens } from "./kicker.js"
import { labelSpecimens } from "./label.js"
import { legendSpecimens } from "./legend.js"
import { logoSpecimens } from "./logo.js"
import { mapPinSpecimens } from "./map-pin.js"
import { milestoneSpecimens } from "./milestone.js"
import { nodeSpecimens } from "./node.js"
import { operatorSpecimens } from "./operator.js"
import { panelSpecimens } from "./panel.js"
import { pictureMaskSpecimens } from "./picture-mask.js"
import { pointSpecimens } from "./point.js"
import { progressBarSpecimens } from "./progress-bar.js"
import { quoteSpecimens } from "./quote.js"
import { rangeBarSpecimens } from "./range-bar.js"
import { ratingSpecimens } from "./rating.js"
import { referenceLineSpecimens } from "./reference-line.js"
import { regionSpecimens } from "./region.js"
import { rowSpecimens } from "./row.js"
import { ruleSpecimens } from "./rule.js"
import { segmentSpecimens } from "./segment.js"
import { setSpecimens } from "./set.js"
import { sliceSpecimens } from "./slice.js"
import { sourceLineSpecimens } from "./source-line.js"
import { sparklineSpecimens } from "./sparkline.js"
import { stepLineSpecimens } from "./step-line.js"
import { swatchSpecimens } from "./swatch.js"
import { swimlaneSpecimens } from "./swimlane.js"
import { targetMarkSpecimens } from "./target-mark.js"
import { thresholdLabelSpecimens } from "./threshold-label.js"
import { tickBoxSpecimens } from "./tick-box.js"
import { tickSpecimens } from "./tick.js"
import { tierSpecimens } from "./tier.js"
import { tileSpecimens } from "./tile.js"
import { timeAxisSpecimens } from "./time-axis.js"
import { titledBoxSpecimens } from "./titled-box.js"
import { trackSpecimens } from "./track.js"
import { whiskerSpecimens } from "./whisker.js"
import { blockUseSamples, blockUses } from "./block-uses.js"
import type { PartSamples } from "./sample.js"
import { axisBreakSamples, backdropSamples, growthArrowSamples } from "./unused-parts.js"

export const partSamples: Readonly<Record<string, PartSamples>> = {
  ...Object.fromEntries(Object.entries(blockUses).map(([part, use]) => [part, blockUseSamples(part, use)])),
  "axis-break": axisBreakSamples,
  backdrop: backdropSamples,
  "growth-arrow": growthArrowSamples,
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
  avatar: (kit) => avatarSpecimens(kit, sampleOf("customer-quote")),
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

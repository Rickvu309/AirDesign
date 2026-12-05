import { checkLayout } from "../block-tree.js"
import { partKits, type Part } from "./kit.js"
import { area } from "./area.js"
import { arrow } from "./arrow.js"
import { avatar } from "./avatar.js"
import { axis } from "./axis.js"
import { axisBreak } from "./axis-break.js"
import { backdrop } from "./backdrop.js"
import { bar } from "./bar.js"
import { bigNumber } from "./big-number.js"
import { boundary } from "./boundary.js"
import { bubble } from "./bubble.js"
import { bpmnPool } from "./bpmn-pool.js"
import { bpmnSymbol } from "./bpmn-symbol.js"
import { bracket } from "./bracket.js"
import { branch } from "./branch.js"
import { caption } from "./caption.js"
import { card } from "./card.js"
import { callout } from "./callout.js"
import { cell } from "./cell.js"
import { chevron } from "./chevron.js"
import { classifier } from "./classifier.js"
import { codeMark } from "./code-mark.js"
import { codeSnippet } from "./code-snippet.js"
import { colorScale } from "./color-scale.js"
import { connector } from "./connector.js"
import { cycleArc } from "./cycle-arc.js"
import { definition } from "./definition.js"
import { delta } from "./delta.js"
import { deviceFrame } from "./device-frame.js"
import { dfdSymbol } from "./dfd-symbol.js"
import { equation } from "./equation.js"
import { flowArrow } from "./flow-arrow.js"
import { gitCommit } from "./git-commit.js"
import { gitTag } from "./git-tag.js"
import { gridline } from "./gridline.js"
import { growthArrow } from "./growth-arrow.js"
import { header } from "./header.js"
import { headerRow } from "./header-row.js"
import { heatCell } from "./heat-cell.js"
import { highlight } from "./highlight.js"
import { iconBadge } from "./icon-badge.js"
import { keyValue } from "./key-value.js"
import { kicker } from "./kicker.js"
import { label } from "./label.js"
import { leaderLine } from "./leader-line.js"
import { directNameWidth, legend, legendNames, seriesKeyEntryWidth } from "./legend.js"
import { line } from "./line.js"
import { listItem } from "./list-item.js"
import { logo } from "./logo.js"
import { mapPin } from "./map-pin.js"
import { markerNumber } from "./marker-number.js"
import { milestone } from "./milestone.js"
import { node } from "./node.js"
import { note } from "./note.js"
import { operator } from "./operator.js"
import { panel } from "./panel.js"
import { pictureMask } from "./picture-mask.js"
import { point } from "./point.js"
import { progressBar } from "./progress-bar.js"
import { quote } from "./quote.js"
import { rangeBar } from "./range-bar.js"
import { rating } from "./rating.js"
import { referenceLine } from "./reference-line.js"
import { region } from "./region.js"
import { row } from "./row.js"
import { rule } from "./rule.js"
import { segment } from "./segment.js"
import { set } from "./set.js"
import { slice } from "./slice.js"
import { sparkline } from "./sparkline.js"
import { statusMark } from "./status-mark.js"
import { sourceLine } from "./source-line.js"
import { stateNotation } from "./state-notation.js"
import { stateOutline } from "./state-outline.js"
import { stateTransition } from "./state-transition.js"
import { stepLine } from "./step-line.js"
import { swatch } from "./swatch.js"
import { swimlane } from "./swimlane.js"
import { tag } from "./tag.js"
import { targetMark } from "./target-mark.js"
import { thresholdLabel } from "./threshold-label.js"
import { tick } from "./tick.js"
import { tickBox } from "./tick-box.js"
import { tier } from "./tier.js"
import { tile } from "./tile.js"
import { timeAxis } from "./time-axis.js"
import { titledBox } from "./titled-box.js"
import { track } from "./track.js"
import { umlActor } from "./uml-actor.js"
import { umlCondition } from "./uml-condition.js"
import { umlEnd } from "./uml-end.js"
import { umlGoal } from "./uml-goal.js"
import { umlSubject } from "./uml-subject.js"
import { valueAxis } from "./value-axis.js"
import { valueLabel } from "./value-label.js"
import { whisker } from "./whisker.js"

export const parts: readonly Part[] = [
  area,
  arrow,
  avatar,
  axis,
  axisBreak,
  backdrop,
  bar,
  bigNumber,
  boundary,
  bpmnPool,
  bpmnSymbol,
  bracket,
  bubble,
  branch,
  callout,
  caption,
  card,
  cell,
  chevron,
  classifier,
  codeMark,
  codeSnippet,
  colorScale,
  connector,
  cycleArc,
  definition,
  delta,
  deviceFrame,
  dfdSymbol,
  equation,
  flowArrow,
  gitCommit,
  gitTag,
  gridline,
  growthArrow,
  header,
  headerRow,
  heatCell,
  highlight,
  iconBadge,
  keyValue,
  kicker,
  label,
  leaderLine,
  legend,
  line,
  listItem,
  logo,
  mapPin,
  markerNumber,
  milestone,
  node,
  note,
  operator,
  panel,
  pictureMask,
  point,
  progressBar,
  quote,
  rangeBar,
  rating,
  referenceLine,
  region,
  row,
  rule,
  segment,
  set,
  slice,
  sparkline,
  statusMark,
  sourceLine,
  stateNotation,
  stateOutline,
  stateTransition,
  stepLine,
  swatch,
  swimlane,
  tag,
  targetMark,
  thresholdLabel,
  tick,
  tickBox,
  tier,
  tile,
  timeAxis,
  titledBox,
  track,
  umlActor,
  umlCondition,
  umlEnd,
  umlGoal,
  umlSubject,
  valueAxis,
  valueLabel,
  whisker,
]

export const kitFor = partKits({
  parts,
  namesForLegend: legendNames,
  nameWidth: directNameWidth,
  keyEntryWidth: seriesKeyEntryWidth,
  checkLayout,
})

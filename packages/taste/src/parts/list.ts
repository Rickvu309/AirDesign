import type { Part } from "./kit.js"
import { area } from "./area/part.js"
import { arrow } from "./arrow/part.js"
import { avatar } from "./avatar/part.js"
import { axis } from "./axis/part.js"
import { axisBreak } from "./axis-break/part.js"
import { backdrop } from "./backdrop/part.js"
import { bar } from "./bar/part.js"
import { bigNumber } from "./big-number/part.js"
import { boundary } from "./boundary/part.js"
import { bpmnPool } from "./bpmn-pool/part.js"
import { bpmnSymbol } from "./bpmn-symbol/part.js"
import { bracket } from "./bracket/part.js"
import { branch } from "./branch/part.js"
import { bubble } from "./bubble/part.js"
import { callout } from "./callout/part.js"
import { caption } from "./caption/part.js"
import { card } from "./card/part.js"
import { cell } from "./cell/part.js"
import { chevron } from "./chevron/part.js"
import { classifier } from "./classifier/part.js"
import { codeMark } from "./code-mark/part.js"
import { codeSnippet } from "./code-snippet/part.js"
import { colorScale } from "./color-scale/part.js"
import { connector } from "./connector/part.js"
import { cycleArc } from "./cycle-arc/part.js"
import { definition } from "./definition/part.js"
import { delta } from "./delta/part.js"
import { deviceFrame } from "./device-frame/part.js"
import { dfdSymbol } from "./dfd-symbol/part.js"
import { equation } from "./equation/part.js"
import { flowArrow } from "./flow-arrow/part.js"
import { gitCommit } from "./git-commit/part.js"
import { gitTag } from "./git-tag/part.js"
import { gridline } from "./gridline/part.js"
import { growthArrow } from "./growth-arrow/part.js"
import { header } from "./header/part.js"
import { headerRow } from "./header-row/part.js"
import { heatCell } from "./heat-cell/part.js"
import { highlight } from "./highlight/part.js"
import { iconBadge } from "./icon-badge/part.js"
import { keyValue } from "./key-value/part.js"
import { kicker } from "./kicker/part.js"
import { label } from "./label/part.js"
import { leaderLine } from "./leader-line/part.js"
import { legend } from "./legend/part.js"
import { line } from "./line/part.js"
import { listItem } from "./list-item/part.js"
import { logo } from "./logo/part.js"
import { mapPin } from "./map-pin/part.js"
import { markerNumber } from "./marker-number/part.js"
import { milestone } from "./milestone/part.js"
import { node } from "./node/part.js"
import { note } from "./note/part.js"
import { operator } from "./operator/part.js"
import { panel } from "./panel/part.js"
import { pictureMask } from "./picture-mask/part.js"
import { point } from "./point/part.js"
import { progressBar } from "./progress-bar/part.js"
import { quote } from "./quote/part.js"
import { rangeBar } from "./range-bar/part.js"
import { rating } from "./rating/part.js"
import { referenceLine } from "./reference-line/part.js"
import { region } from "./region/part.js"
import { row } from "./row/part.js"
import { rule } from "./rule/part.js"
import { segment } from "./segment/part.js"
import { set } from "./set/part.js"
import { slice } from "./slice/part.js"
import { sourceLine } from "./source-line/part.js"
import { sparkline } from "./sparkline/part.js"
import { stateNotation } from "./state-notation/part.js"
import { stateOutline } from "./state-outline/part.js"
import { stateTransition } from "./state-transition/part.js"
import { statusMark } from "./status-mark/part.js"
import { stepLine } from "./step-line/part.js"
import { swatch } from "./swatch/part.js"
import { swimlane } from "./swimlane/part.js"
import { tag } from "./tag/part.js"
import { targetMark } from "./target-mark/part.js"
import { thresholdLabel } from "./threshold-label/part.js"
import { tick } from "./tick/part.js"
import { tickBox } from "./tick-box/part.js"
import { tier } from "./tier/part.js"
import { tile } from "./tile/part.js"
import { timeAxis } from "./time-axis/part.js"
import { titledBox } from "./titled-box/part.js"
import { track } from "./track/part.js"
import { umlActor } from "./uml-actor/part.js"
import { umlCondition } from "./uml-condition/part.js"
import { umlEnd } from "./uml-end/part.js"
import { umlGoal } from "./uml-goal/part.js"
import { umlSubject } from "./uml-subject/part.js"
import { valueAxis } from "./value-axis/part.js"
import { valueLabel } from "./value-label/part.js"
import { whisker } from "./whisker/part.js"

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
  branch,
  bubble,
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
  sourceLine,
  sparkline,
  stateNotation,
  stateOutline,
  stateTransition,
  statusMark,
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

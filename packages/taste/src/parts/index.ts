import { measureWith, numberVariable, textFromMarkdown, type Theme, type Variables } from "@airdesign/doom"
import { type Child, checkLayout, markPart, type TemplateNode } from "../block-tree.js"
import { joinNumberUnits } from "../number-units.js"
import { newDeckTheme } from "../styles.js"
import { formats, variablesOf } from "../variables.js"
import { agendaItem } from "./agenda-item.js"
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
import { bracket } from "./bracket.js"
import { branch } from "./branch.js"
import { caption } from "./caption.js"
import { card } from "./card.js"
import { callout } from "./callout.js"
import { cell } from "./cell.js"
import { chevron } from "./chevron.js"
import { codeMark } from "./code-mark.js"
import { codeSnippet } from "./code-snippet.js"
import { colorScale } from "./color-scale.js"
import { connector } from "./connector.js"
import { cycleArc } from "./cycle-arc.js"
import { definition } from "./definition.js"
import type { Group, Kit } from "./define-part.js"
import { delta } from "./delta.js"
import { deviceFrame } from "./device-frame.js"
import { differenceArrow } from "./difference-arrow.js"
import { equation } from "./equation.js"
import { flowArrow } from "./flow-arrow.js"
import { footnote } from "./footnote.js"
import { gridline } from "./gridline.js"
import { growthArrow } from "./growth-arrow.js"
import { header } from "./header.js"
import { headerRow } from "./header-row.js"
import { heatCell } from "./heat-cell.js"
import { highlight } from "./highlight.js"
import { iconBadge } from "./icon-badge.js"
import { iconWithText } from "./icon-with-text.js"
import { keycap } from "./keycap.js"
import { keyValue } from "./key-value.js"
import { kicker } from "./kicker.js"
import { label } from "./label.js"
import { leaderLine } from "./leader-line.js"
import { legend, legendNames } from "./legend.js"
import { lifeline } from "./lifeline.js"
import { line } from "./line.js"
import { listItem } from "./list-item.js"
import { logo } from "./logo.js"
import { logoTile } from "./logo-tile.js"
import { mapPin } from "./map-pin.js"
import { markerNumber } from "./marker-number.js"
import { milestone } from "./milestone.js"
import { node } from "./node.js"
import { note } from "./note.js"
import { operator } from "./operator.js"
import { panel } from "./panel.js"
import { pictogramUnit } from "./pictogram-unit.js"
import { pictureMask } from "./picture-mask.js"
import { pictureWithCaption } from "./picture-with-caption.js"
import { point } from "./point.js"
import { progressBar } from "./progress-bar.js"
import { quote } from "./quote.js"
import { rangeBar } from "./range-bar.js"
import { rating } from "./rating.js"
import { referenceLine } from "./reference-line.js"
import { region } from "./region.js"
import { ribbon } from "./ribbon.js"
import { row } from "./row.js"
import { rule } from "./rule.js"
import { scaleBar } from "./scale-bar.js"
import { segment } from "./segment.js"
import { set } from "./set.js"
import { slice } from "./slice.js"
import { sparkline } from "./sparkline.js"
import { spokeAxis } from "./spoke-axis.js"
import { statusMark } from "./status-mark.js"
import { sourceLine } from "./source-line.js"
import { stepIndicator } from "./step-indicator.js"
import { stepLine } from "./step-line.js"
import { swatch } from "./swatch.js"
import { swimlane } from "./swimlane.js"
import { tag } from "./tag.js"
import { takeaway } from "./takeaway.js"
import { targetMark } from "./target-mark.js"
import { thresholdLabel } from "./threshold-label.js"
import { tick } from "./tick.js"
import { tickBox } from "./tick-box.js"
import { tier } from "./tier.js"
import { tile } from "./tile.js"
import { timeAxis } from "./time-axis.js"
import { titledBox } from "./titled-box.js"
import { track } from "./track.js"
import { valueAxis } from "./value-axis.js"
import { valueLabel } from "./value-label.js"
import { videoPlaceholder } from "./video-placeholder.js"
import { whisker } from "./whisker.js"

type Part = {
  readonly name: string
  readonly props: Readonly<Record<string, { readonly options?: readonly unknown[] }>>
  readonly group: Group
  readonly tier: "simple" | "compound"
  readonly holds?: true
  readonly build: (props: unknown, kit: Kit, content?: readonly Child[]) => TemplateNode
}

export const parts: readonly Part[] = [
  agendaItem,
  area,
  arrow,
  avatar,
  axis,
  axisBreak,
  backdrop,
  bar,
  bigNumber,
  boundary,
  bracket,
  bubble,
  branch,
  callout,
  caption,
  card,
  cell,
  chevron,
  codeMark,
  codeSnippet,
  colorScale,
  connector,
  cycleArc,
  definition,
  delta,
  deviceFrame,
  differenceArrow,
  equation,
  flowArrow,
  footnote,
  gridline,
  growthArrow,
  header,
  headerRow,
  heatCell,
  highlight,
  iconBadge,
  iconWithText,
  keycap,
  keyValue,
  kicker,
  label,
  leaderLine,
  legend,
  lifeline,
  line,
  listItem,
  logo,
  logoTile,
  mapPin,
  markerNumber,
  milestone,
  node,
  note,
  operator,
  panel,
  pictogramUnit,
  pictureMask,
  pictureWithCaption,
  point,
  progressBar,
  quote,
  rangeBar,
  rating,
  referenceLine,
  region,
  ribbon,
  row,
  rule,
  scaleBar,
  segment,
  set,
  slice,
  sparkline,
  spokeAxis,
  statusMark,
  sourceLine,
  stepIndicator,
  stepLine,
  swatch,
  swimlane,
  tag,
  takeaway,
  targetMark,
  thresholdLabel,
  tick,
  tickBox,
  tier,
  tile,
  timeAxis,
  titledBox,
  track,
  valueAxis,
  valueLabel,
  videoPlaceholder,
  whisker,
]

const registered = new Map(parts.map((part) => [part.name, part]))

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const estimateLabel = measureWith({})

function keepNumberUnits(node: TemplateNode): TemplateNode {
  const children = node.children?.map(keepNumberUnits)
  const built = children?.some((child, index) => child !== node.children?.[index]) ? { ...node, children } : node
  const { props } = built
  const text = props?.text
  if (typeof text !== "object" || text.wrap === "none") return built
  const chars = joinNumberUnits(text.chars)
  return chars === text.chars ? built : { ...built, props: { ...props, text: { ...text, chars } } }
}

export function kitFor(
  owner: { readonly name: string; readonly tier?: Part["tier"] },
  {
    theme = newDeckTheme,
    variables = variablesOf(theme, formats[0]!.size),
    used = () => {},
  }: {
    readonly theme?: Theme
    readonly variables?: Variables
    readonly used?: (part: string, owner: string, props: unknown) => void
  } = {},
): Kit {
  return {
    legendNames(entries, groups, sampleSize) {
      return legendNames(this, entries, groups, sampleSize)
    },
    labelSize: (text) => estimateLabel(textFromMarkdown(text, "caption"), theme, null),
    number: (reference) => numberVariable(variables, reference.slice(1, -1)),
    part(name, props = {}, { children, layout, ...at } = {}) {
      const part = registered.get(name)
      if (part === undefined) throw new Error(`${owner.name}: unknown part ${name}`)
      if (name === "swatch" && owner.name !== "legend") throw new Error(`${owner.name}: place swatch through legend`)
      if (owner.tier === "compound" && part.tier !== "simple")
        throw new Error(`${owner.name}: use a simple part in place of ${name}`)
      const holds = children !== undefined || layout !== undefined
      if (holds && part.group !== "container" && part.holds !== true)
        throw new Error(`${owner.name}: ${name} holds no content`)
      const placed = { ...at, ...(layout === undefined ? {} : { layout }) }
      checkLayout({ type: "frame", name, props: placed, children: children ?? [] })
      used(name, owner.name, props)
      const node = part.build(props, kitFor(part, { theme, variables, used }), children)
      if (holds && part.holds === true && node.type !== "frame")
        throw new Error(`${owner.name}: ${name} holds no content in this treatment`)
      if (layout !== undefined && node.props?.layout !== undefined)
        throw new Error(`${owner.name}: ${name} lays out its own content`)
      const own = node.props?.plot
      const plot = isRecord(own) && isRecord(placed.plot) ? { plot: { ...own, ...placed.plot } } : {}
      return markPart(keepNumberUnits({ ...node, props: { ...node.props, ...placed, ...plot } }), name)
    },
  }
}

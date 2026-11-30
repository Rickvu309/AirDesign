import { type Child, checkLayout, markPart, type TemplateNode } from "../block-tree.js"
import { area } from "./area.js"
import { arrow } from "./arrow.js"
import { axis } from "./axis.js"
import { bar } from "./bar.js"
import { bigNumber } from "./big-number.js"
import { boundary } from "./boundary.js"
import { branch } from "./branch.js"
import { caption } from "./caption.js"
import { card } from "./card.js"
import { cell } from "./cell.js"
import type { Group, Kit } from "./definition.js"
import { gridline } from "./gridline.js"
import { header } from "./header.js"
import { headerRow } from "./header-row.js"
import { highlight } from "./highlight.js"
import { keycap } from "./keycap.js"
import { kicker } from "./kicker.js"
import { label } from "./label.js"
import { legend } from "./legend.js"
import { line } from "./line.js"
import { listItem } from "./list-item.js"
import { milestone } from "./milestone.js"
import { node } from "./node.js"
import { note } from "./note.js"
import { operator } from "./operator.js"
import { progressBar } from "./progress-bar.js"
import { rangeBar } from "./range-bar.js"
import { referenceLine } from "./reference-line.js"
import { row } from "./row.js"
import { rule } from "./rule.js"
import { segment } from "./segment.js"
import { statusMark } from "./status-mark.js"
import { stepLine } from "./step-line.js"
import { tag } from "./tag.js"
import { thresholdLabel } from "./threshold-label.js"
import { timeAxis } from "./time-axis.js"
import { valueLabel } from "./value-label.js"

type Part = {
  readonly name: string
  readonly props: Readonly<Record<string, { readonly options?: readonly unknown[] }>>
  readonly group: Group
  readonly tier: "simple" | "compound"
  readonly build: (props: unknown, kit: Kit, content?: readonly Child[]) => TemplateNode
}

export const parts: readonly Part[] = [
  area,
  arrow,
  axis,
  bar,
  bigNumber,
  boundary,
  branch,
  caption,
  card,
  cell,
  gridline,
  header,
  headerRow,
  highlight,
  keycap,
  kicker,
  label,
  legend,
  line,
  listItem,
  milestone,
  node,
  note,
  operator,
  progressBar,
  rangeBar,
  referenceLine,
  row,
  rule,
  segment,
  statusMark,
  stepLine,
  tag,
  thresholdLabel,
  timeAxis,
  valueLabel,
]

const registered = new Map(parts.map((part) => [part.name, part]))

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export function kitFor(
  owner: { readonly name: string; readonly tier?: Part["tier"] },
  used: (part: string) => void = () => {},
): Kit {
  return {
    part(name, props = {}, { children, layout, ...at } = {}) {
      const part = registered.get(name)
      if (part === undefined) throw new Error(`${owner.name}: unknown part ${name}`)
      if (owner.tier === "compound" && part.tier !== "simple")
        throw new Error(`${owner.name}: use a simple part in place of ${name}`)
      const holds = children !== undefined || layout !== undefined
      if (holds && part.group !== "container") throw new Error(`${owner.name}: ${name} holds no content`)
      const placed = { ...at, ...(layout === undefined ? {} : { layout }) }
      checkLayout({ type: "frame", name, props: placed, children: children ?? [] })
      used(name)
      const node = part.build(props, kitFor(part, used), children)
      if (layout !== undefined && node.props?.layout !== undefined)
        throw new Error(`${owner.name}: ${name} lays out its own content`)
      const own = node.props?.plot
      const plot = isRecord(own) && isRecord(placed.plot) ? { plot: { ...own, ...placed.plot } } : {}
      return markPart({ ...node, props: { ...node.props, ...placed, ...plot } })
    },
  }
}

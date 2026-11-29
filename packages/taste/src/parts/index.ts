import { type Child, checkLayout, markPart, type TemplateNode } from "../block-tree.js"
import { axis } from "./axis.js"
import { bigNumber } from "./big-number.js"
import { caption } from "./caption.js"
import { card } from "./card.js"
import type { Group, Kit } from "./definition.js"
import { header } from "./header.js"
import { kicker } from "./kicker.js"
import { label } from "./label.js"
import { listItem } from "./list-item.js"
import { milestone } from "./milestone.js"
import { operator } from "./operator.js"
import { progressBar } from "./progress-bar.js"
import { rule } from "./rule.js"
import { timeAxis } from "./time-axis.js"

type Part = {
  readonly name: string
  readonly group: Group
  readonly tier: "simple" | "compound"
  readonly build: (props: unknown, kit: Kit, content?: readonly Child[]) => TemplateNode
}

export const parts: readonly Part[] = [
  axis,
  bigNumber,
  caption,
  card,
  header,
  kicker,
  label,
  listItem,
  milestone,
  operator,
  progressBar,
  rule,
  timeAxis,
]

const registered = new Map(parts.map((part) => [part.name, part]))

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
      return markPart({ ...node, props: { ...node.props, ...placed } })
    },
  }
}

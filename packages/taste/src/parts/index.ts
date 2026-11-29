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

type Settings = Readonly<Record<string, unknown>>

type Part = {
  readonly name: string
  readonly group: Group
  readonly tier: "simple" | "compound"
  readonly settings: Settings
  readonly build: (props: unknown, kit: Kit, settings?: never, content?: readonly Child[]) => TemplateNode
}

export type PartTuning = Readonly<Record<string, Settings>>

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

const isRecord = (value: unknown): value is Settings =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const isAlias = (value: unknown) => typeof value === "string" && /^\{[^{}]+\}$/.test(value)

function tuned(own: Settings, tuning: Settings | undefined): Settings {
  if (tuning === undefined) return own
  return Object.fromEntries(
    Object.entries(own).map(([key, value]) => {
      if (!Object.hasOwn(tuning, key)) return [key, value]
      return [key, isRecord(value) ? tuned(value, tuning[key] as Settings) : tuning[key]]
    }),
  )
}

export function kitFor(
  owner: { readonly name: string; readonly tier?: Part["tier"] },
  tuning: PartTuning = {},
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
      const settings = tuned(part.settings, tuning[name]) as never
      used(name)
      const node = part.build(props, kitFor(part, tuning, used), settings, children)
      if (layout !== undefined && node.props?.layout !== undefined)
        throw new Error(`${owner.name}: ${name} lays out its own content`)
      return markPart({ ...node, props: { ...node.props, ...placed } })
    },
  }
}

function fits(own: unknown, tuning: unknown): boolean {
  if (isRecord(own))
    return (
      isRecord(tuning) &&
      Object.entries(tuning).every(([key, value]) => Object.hasOwn(own, key) && fits(own[key], value))
    )
  return typeof own === typeof tuning && isAlias(own) === isAlias(tuning)
}

export function readTuning(raw: unknown, where: string): PartTuning {
  if (raw === undefined) return {}
  if (!isRecord(raw)) throw new Error(`${where}: parts maps a part name to its settings`)
  for (const [name, settings] of Object.entries(raw)) {
    const part = registered.get(name)
    if (part === undefined) throw new Error(`${where}: no part ${name}`)
    if (!isRecord(settings)) throw new Error(`${where}: ${name} maps a setting name to its value`)
    for (const [key, value] of Object.entries(settings)) {
      if (!Object.hasOwn(part.settings, key)) throw new Error(`${where}: ${name} has no setting ${key}`)
      if (!fits(part.settings[key], value))
        throw new Error(`${where}: ${name} ${key} must be shaped like ${JSON.stringify(part.settings[key])}`)
    }
  }
  return raw as PartTuning
}

import { checkLayout, type Content, markPart, type TemplateNode } from "../block-tree.js"
import { bigNumber } from "./big-number.js"
import { caption } from "./caption.js"
import type { Group, Kit } from "./definition.js"
import { label } from "./label.js"
import { rule } from "./rule.js"

type Settings = Readonly<Record<string, unknown>>

type Part = {
  readonly name: string
  readonly group: Group
  readonly tier: "simple" | "compound"
  readonly settings: Settings
  readonly build: (props: unknown, kit: Kit, settings?: never) => TemplateNode
}

export type PartTuning = Readonly<Record<string, Settings>>

export const parts: readonly Part[] = [bigNumber, caption, label, rule]

const registered = new Map(parts.map((part) => [part.name, part]))

function holding(owner: string, part: Part, node: TemplateNode, { props = {}, children }: Content): TemplateNode {
  if (part.group !== "container" || node.type !== "frame") throw new Error(`${owner}: ${part.name} holds no content`)
  checkLayout({ type: "frame", name: node.name, props, children })
  const own = Object.keys(props).find((key) => Object.hasOwn(node.props ?? {}, key))
  if (own !== undefined) throw new Error(`${owner}: ${part.name} sets its own ${own}`)
  return { ...node, props: { ...node.props, ...props }, children: [...(node.children ?? []), ...children] }
}

export function kitFor(
  owner: { readonly name: string; readonly tier?: Part["tier"] },
  tuning: PartTuning = {},
  used: (part: string) => void = () => {},
): Kit {
  return {
    part(name, props = {}, content) {
      const part = registered.get(name)
      if (part === undefined) throw new Error(`${owner.name}: unknown part ${name}`)
      if (owner.tier === "compound" && part.tier !== "simple")
        throw new Error(`${owner.name}: use a simple part in place of ${name}`)
      const settings = { ...part.settings, ...tuning[name] } as never
      used(name)
      const node = part.build(props, kitFor(part, tuning, used), settings)
      return markPart(content === undefined ? node : holding(owner.name, part, node, content))
    },
  }
}

const isRecord = (value: unknown): value is Settings =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const isAlias = (value: unknown) => typeof value === "string" && /^\{[^{}]+\}$/.test(value)

function sameShape(own: unknown, tuned: unknown): boolean {
  if (isRecord(own))
    return (
      isRecord(tuned) &&
      Object.keys(tuned).length === Object.keys(own).length &&
      Object.entries(own).every(([key, value]) => Object.hasOwn(tuned, key) && sameShape(value, tuned[key]))
    )
  return typeof own === typeof tuned && isAlias(own) === isAlias(tuned)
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
      if (!sameShape(part.settings[key], value))
        throw new Error(`${where}: ${name} ${key} must be shaped like ${JSON.stringify(part.settings[key])}`)
    }
  }
  return raw as PartTuning
}

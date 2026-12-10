import { propOf } from "./doom-walk.js"
import type { Node } from "./doom.js"
import type { NodeId } from "./ids.js"
import { heldByMark, keptByHand } from "./linked-block.js"
import { type Reader, describe, naming, reject, shapeOf } from "./read-kit.js"
import { type PropName, accepts, props } from "./props.js"
import type { NodeType } from "./props.js"
import { type Refusal, refuse } from "./refusal.js"

export type Hand = Readonly<Record<string, true>>
export type HandWriteKey = `hand.${string}`

export const handLimits = { count: 64 } as const

export const blockMark = "block"

const prefix = "hand."
export const markedInside: ReadonlySet<PropName> = new Set<PropName>(["box", "text"])

const keysOf = (read: Reader<unknown>): readonly string[] =>
  Object.keys((shapeOf(read) as { readonly object: object }).object).map((key) => key.replace(/\?$/, ""))

let known: ReadonlySet<string> | undefined

export function handFields(): ReadonlySet<string> {
  known ??= new Set([
    blockMark,
    ...(Object.keys(props) as PropName[])
      .filter((prop) => keptByHand(prop, true) || heldByMark(prop))
      .flatMap((prop) => (markedInside.has(prop) ? keysOf(props[prop].read).map((key) => `${prop}.${key}`) : [prop])),
  ])
  return known
}

const marksHeldBy = (type: NodeType): boolean => (accepts[type] as readonly PropName[]).includes("hand")

export const isHandWriteKey = (key: string): key is HandWriteKey => key.startsWith(prefix)

export const handFieldOf = (key: HandWriteKey): string => key.slice(prefix.length)

export const handWriteKey = (field: string): HandWriteKey => `${prefix}${field}`

export function readHandWriteKey(raw: unknown): HandWriteKey | undefined {
  return typeof raw === "string" && isHandWriteKey(raw) && handFields().has(handFieldOf(raw)) ? raw : undefined
}

export const readHandMark = (raw: unknown): true => (raw === true ? true : reject())

export const readHand: Reader<Hand> = describe(
  (raw: unknown): Hand => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return reject()
    const fields = Object.keys(raw)
    if (fields.length === 0) return reject()
    if (fields.length > handLimits.count) return naming(fields[handLimits.count]!, () => reject("limit"))
    for (const field of fields)
      naming(field, () =>
        handFields().has(field) && (raw as Record<string, unknown>)[field] === true ? true : reject(),
      )
    return Object.fromEntries(fields.map((field) => [field, true]))
  },
  () => ({ hand: { fields: [...handFields()].sort(), count: handLimits.count, mark: true } }),
)

export function withHandMark(hand: Hand | undefined, field: string, value: true | null): Hand | undefined {
  const next: Record<string, true> = { ...hand }
  if (value === null) delete next[field]
  else next[field] = true
  return Object.keys(next).length === 0 ? undefined : next
}

export function marksAfter(layer: Node, key: HandWriteKey, value: unknown, id: NodeId): Hand | null | Refusal {
  const field = handFieldOf(key)
  if (!marksHeldBy(layer.type) || !handFields().has(field) || (value !== true && value !== null))
    return refuse("shape", id, key)
  const hand = withHandMark(propOf(layer, "hand"), field, value)
  return Object.keys(hand ?? {}).length <= handLimits.count ? (hand ?? null) : refuse("limit", id, key)
}

export const handOf = (node: Node | undefined): Hand => propOf(node, "hand") ?? {}

export const drawnFresh = (root: Node | undefined): boolean => propOf(root, "hand")?.[blockMark] === true

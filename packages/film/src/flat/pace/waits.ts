import type { Move } from "@airdesign/doom"
import { appears, type Look, looksOf } from "../plan/camera.js"
import type { Directed } from "../plan/plan.js"
import { pathsIn } from "../plan/stand.js"
import { markedBy, type Moves, type Span, type Spans } from "../plan/when.js"

export type Part = { readonly layer: string; readonly move: number } | { readonly look: number }
export type Node = Span & {
  readonly key: string
  readonly layer: string
  readonly refs: readonly string[]
  readonly mark: "with" | "after" | "before" | undefined
  readonly press: boolean
  readonly fixed: boolean
  readonly within: readonly string[]
  readonly comes: boolean
  readonly drifts: boolean
}
export type Waits = {
  readonly nodes: ReadonlyMap<string, Node>
  readonly held: ReadonlySet<string>
  readonly own: ReadonlySet<string>
  readonly led: ReadonlyMap<string, string>
}

export const touch = 0.1
export const answers = 1
const soon = 0.5
const drift = 1.5

export const keyOf = (part: Part) =>
  "look" in part ? `look ${String(part.look)}` : `${part.layer} ${String(part.move)}`
export const markOf = (each: Pick<Move, "with" | "after" | "before">) =>
  (["with", "after", "before"] as const).find((name) => each[name] !== undefined)

function lookNode(look: Look, at: number, spans: Spans): Node {
  const { start, end, opens } = look
  const mark = markOf(look)
  const on = mark && look[mark]
  const drifts = look.feel === "even" && end - start >= drift
  const refs = [...((on && spans.get(on.layer)?.keys()) ?? [])]
    .filter((id) => on!.move === undefined || on!.move === id)
    .map((move) => keyOf({ layer: on!.layer, move }))
  return {
    key: keyOf({ look: at }),
    layer: "",
    start,
    end,
    refs,
    mark,
    press: false,
    fixed: opens,
    within: [],
    comes: false,
    drifts,
  }
}

export function nodesIn({ timing, layers }: Directed, all: Moves, spans: Spans): ReadonlyMap<string, Node> {
  const paths = pathsIn(layers)
  const moves = Object.entries(all).flatMap(([layer, own]) => {
    const within = paths.get(layer)?.flatMap(({ id }) => (id === layer ? [] : [id])) ?? []
    return own.moves.map((move): Node => {
      const mark = markOf(move)
      return {
        ...spans.get(layer)!.get(move.id)!,
        ...{
          key: keyOf({ layer, move: move.id }),
          layer,
          mark,
          press: move.press !== undefined,
          fixed: false,
          within,
          comes: appears(move),
          drifts: false,
        },
        refs: (markedBy(all, layer, move) ?? []).map(({ id }) => keyOf({ layer: move[mark!]!.layer, move: id })),
      }
    })
  })
  const looks = looksOf(timing, spans, []).map((look, at) => lookNode(look, at, spans))
  return new Map([...moves, ...looks].map((node) => [node.key, node]))
}

function heldBy(nodes: Waits["nodes"], parts: readonly Part[]): ReadonlySet<string> {
  const held = new Set<string>()
  const hold = (key: string, press: boolean) => {
    const node = nodes.get(key)
    if (node === undefined || node.fixed || held.has(key)) return
    held.add(key)
    if (!press) return
    const isWay = (ref: Node) => ref.layer === node.layer && !ref.press
    for (const ref of node.refs) if (isWay(nodes.get(ref)!)) hold(ref, press)
  }
  for (const part of parts) hold(keyOf(part), nodes.get(keyOf(part))?.press === true)
  return held
}

export function waitsFor(nodes: Waits["nodes"], parts: readonly Part[], inside: readonly Part[] = []): Waits {
  const own = heldBy(nodes, parts)
  const held = new Set([...own, ...heldBy(nodes, inside)])
  const led = new Map<string, string>()
  const open = [...held]
  while (open.length > 0) {
    const lead = nodes.get(open.shift()!)!
    for (const node of nodes.values()) {
      if (held.has(node.key) || led.has(node.key) || node.fixed) continue
      const waits = Math.max(lead.press ? 0 : -Infinity, node.start - lead.end)
      const isInside = lead.comes && node.within.includes(lead.layer) && node.start >= lead.start
      const isNext =
        node.start > lead.start - touch &&
        waits > -touch &&
        (lead.press || node.layer === lead.layer || node.layer === "")
      const follows = node.refs.length === 0 && (isInside || isNext) && waits <= (lead.press ? answers : soon)
      if (!node.refs.includes(lead.key) && !follows) continue
      led.set(node.key, lead.key)
      if (!node.drifts) open.push(node.key)
    }
  }
  return { nodes, held, own, led }
}

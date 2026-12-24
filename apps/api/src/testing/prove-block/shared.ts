import * as doom from "@airdesign/doom"
import {
  BlockPropertyError,
  block,
  blockOf,
  fitMeasure,
  formats,
  placementRules,
  problemRules,
  refitBlocks,
  startRules,
  style,
  variablesOf,
} from "@airdesign/taste"
import { blockProving } from "@airdesign/taste/testing"

export type Status = "PASS" | "FAIL" | "NOT RUN"
export type Box = {
  readonly box: string
  readonly status: Status
  readonly evidence: string
  readonly input?: unknown
  readonly seconds?: number
}
export type Deck = { readonly theme: doom.Theme; readonly size: doom.ProductSize }
export type Schema = NonNullable<ReturnType<typeof blockProving.schemaOf>>
export type Property = Schema[string]
export type Room = Partial<Pick<doom.Props["box"], "w" | "h">>

export const fit = fitMeasure
export const house = style("house")!.theme
export const decks = formats.map(({ name, size }) => ({ format: name, deck: { theme: house, size } }))
const faultCodes = new Set(["overlap", "small-text", "overflow", "off-slide"])

export const short = (value: unknown): string => {
  const text = typeof value === "string" ? value : (JSON.stringify(value) ?? String(value))
  return text.length > 160 ? `${text.slice(0, 157)}...` : text
}

export type Built =
  | { readonly kind: "drawn"; readonly tree: doom.TreeNode }
  | { readonly kind: "refused"; readonly field: string; readonly note: string }
  | { readonly kind: "broke"; readonly note: string }

export const heldMs = 3_000
export const stalls = new Map<string, string>()

export function threadMs<T>(work: () => T): { readonly ms: number; readonly done: T } {
  const before = process.threadCpuUsage()
  const done = work()
  const { user, system } = process.threadCpuUsage(before)
  return { ms: Math.round((user + system) / 1000), done }
}

export function stalled(name: string, what: string, ms: number): void {
  if (ms >= heldMs && !stalls.has(name)) stalls.set(name, `${what} held the thread ${String(ms)} ms`)
}

export function built(name: string, props: unknown, deck: Deck, room: Room = {}): Built {
  const { ms, done } = threadMs(() => drawnOrRefused(name, props, deck, room))
  stalled(name, short(props), ms)
  return done
}

function drawnOrRefused(name: string, props: unknown, deck: Deck, room: Room): Built {
  try {
    return { kind: "drawn", tree: block(name, props, { ...deck, room }) }
  } catch (error) {
    if (error instanceof BlockPropertyError) return { kind: "refused", field: error.field, note: error.message }
    if (error instanceof doom.TreeRefused) return { kind: "broke", note: `Doom refused the drawing: ${String(error)}` }
    return { kind: "broke", note: String(error) }
  }
}

export function bodyOf(deck: Deck) {
  const variables = variablesOf(deck.theme, deck.size)
  const at = (key: string) => Number(variables[`layout.region.body.${key}`])
  return { x: Number(variables["layout.margin.side"]), y: at("y"), w: at("w"), h: at("h") }
}

export function onSlide(tree: doom.TreeNode, deck: Deck, room: Room = {}) {
  const props = tree.props as doom.Props
  const whole = props.origin?.form === "poster" || blockOf(props.origin?.block ?? "")?.fills === "slide"
  const at = whole ? { x: 0, y: 0 } : bodyOf(deck)
  const placed = { ...tree, props: { ...props, box: { ...props.box, x: at.x, y: at.y, ...room } } }
  const { doom: fold, slides } = doom.doomFromTree({ ...deck, slides: [{ children: [placed] }] })
  const slide = slides[0]!
  return { fold, slide, root: doom.childrenOf(fold, slide)[0]! }
}

const nameIn = (fold: doom.Doom, raw: string) => {
  const id = doom.readNodeId(raw)
  return (id === undefined ? undefined : doom.propOf(fold.nodes.get(id), "name")) ?? raw
}

const paints = (node: doom.Resolved) =>
  node.type === "shape" || node.fills.length > 0 || node.strokes.length > 0 || node.effects.length > 0

function spillOf(fold: doom.Doom, root: doom.Resolved): string | undefined {
  const { w, h } = root.box
  let worst: { readonly past: number; readonly what: string } | undefined
  const walk = (node: doom.Resolved, x: number, y: number) => {
    for (const kid of node.children) {
      const left = x + kid.box.x
      const top = y + kid.box.y
      const past = Math.max(-left, -top, left + kid.box.w - w, top + kid.box.h - h)
      if (paints(kid) && past > 1 && (worst === undefined || past > worst.past))
        worst = {
          past,
          what: `"${nameIn(fold, kid.id)}" lies ${String(Math.round(past))} px outside the block's frame`,
        }
      walk(kid, left, top)
    }
  }
  walk(root, 0, 0)
  return worst?.what
}

export function faultsOf(fold: doom.Doom, slide: doom.NodeId): readonly string[] {
  const painted = doom.resolveSlide(fold, slide, fit)
  const spill = painted[0] === undefined ? undefined : spillOf(fold, painted[0])
  const found = doom
    .slideLayoutProblems(fold, slide, painted, fit, problemRules)
    .filter(({ code }) => faultCodes.has(code))
    .map(
      (problem) =>
        `"${nameIn(fold, problem.node)}" ${problem.code}${"with" in problem ? ` with "${nameIn(fold, problem.with)}"` : ""}`,
    )
  return [...(spill === undefined ? [] : [spill]), ...found]
}

let edits = 0
const mint = () => doom.nodeId(`prove:${String((edits += 1))}`)
export const authors = {
  person: { kind: "person", id: "prove" },
  agent: { kind: "agent", id: "prove" },
} as const satisfies Readonly<Record<string, doom.Author>>

type Landing = { readonly after: doom.Doom; readonly edit: doom.Edit }

export function landed(fold: doom.Doom, intent: doom.Intent, author: doom.Author): Landing | string {
  const compiled = doom.intentWrites(fold, [intent], {
    mint,
    placement: placementRules,
    starts: startRules,
    measure: fit,
  })
  if (doom.isRefusal(compiled)) return short(compiled)
  const once = `prove-${String((edits += 1))}`
  const landing = doom.land(fold, compiled.writes, {
    author: author.kind === "agent" ? { ...author, run: once } : author,
    ...(author.kind === "agent" ? { phase: "start" as const } : {}),
    once,
    measure: fit,
    starts: startRules,
    refit: refitBlocks,
    variables: variablesOf,
  })
  return doom.isRefusal(landing) ? short(landing) : landing
}

export function undone(before: doom.Doom, landing: Landing): doom.Doom | string {
  const after = landing.after
  const author = landing.edit.author
  const back = doom.undo(
    after,
    { before, step: { ...landing.edit, rev: after.rev } },
    {
      author,
      once: `prove-${String((edits += 1))}`,
      measure: fit,
      owned: new Set([after.rev]),
      variables: variablesOf,
    },
  )
  return doom.isRefusal(back) ? short(back) : back.after
}

export function subtree(fold: doom.Doom, root: doom.NodeId): readonly unknown[] {
  const { nodes } = doom.foldToJson(fold) as {
    readonly nodes: Readonly<Record<string, Readonly<Record<string, unknown>>>>
  }
  return [root, ...doom.descendantsOf(fold, root).map(({ id }) => id)].map((id) => {
    const { rev: _rev, ...kept } = nodes[id] ?? {}
    return kept
  })
}

export const pass = (box: string, evidence: string): Box => ({ box, status: "PASS", evidence })
export const fail = (box: string, evidence: string, input?: unknown): Box => ({
  box,
  status: "FAIL",
  evidence,
  ...(input === undefined ? {} : { input }),
})
export const notRun = (box: string, evidence: string): Box => ({ box, status: "NOT RUN", evidence })

export type Fault = { readonly what: string; readonly input?: unknown }

export function verdict(box: string, tried: string, faults: readonly Fault[], quiet: string): Box {
  const first = faults[0]
  if (first === undefined) return pass(box, quiet)
  const more = faults.length === 1 ? "" : ` (${String(faults.length)} of ${tried} fail; first shown)`
  return fail(box, `${first.what}${more}`, first.input)
}

type Answer = Exclude<Built, { readonly kind: "drawn" }> | { readonly kind: "drawn" }
let asked: { readonly name: string; readonly answers: Map<string, Answer> } = { name: "", answers: new Map() }

export function answered(name: string, field: string, value: unknown, answer: () => Answer): Answer {
  if (asked.name !== name) asked = { name, answers: new Map() }
  const question = `${field}:${JSON.stringify(value)}`
  const known = asked.answers.get(question)
  if (known !== undefined) return known
  const made = answer()
  const kept: Answer = made.kind === "drawn" ? { kind: "drawn" } : made
  asked.answers.set(question, kept)
  return kept
}

const rootOf = (field: string) => field.split(/[.[]/u)[0]!

export const sizeFields = new Set(["box", "box.w", "box.h", "block", "props"])

export function fairRefusal(schema: Readonly<Record<string, unknown>>, key: string, field: string, note: string) {
  if (sizeFields.has(field) || rootOf(field) === key || Object.hasOwn(schema, rootOf(field))) return true
  return key !== "" && note.includes(key.replace(/s$/u, ""))
}

const capsField = (key: string, field: string) => field === "props" || rootOf(field) === key

export const refusalOf =
  (name: string, deck: Deck) =>
  (field: string, value: unknown): string | undefined => {
    if (stalls.has(name)) return stalls.get(name)
    const answer = answered(name, field, value, () => built(name, { [field]: value }, deck))
    if (answer.kind === "broke") return answer.note
    return answer.kind === "refused" && capsField(field, answer.field) ? answer.note : undefined
  }

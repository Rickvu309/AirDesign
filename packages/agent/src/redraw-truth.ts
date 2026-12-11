import * as doom from "@airdesign/doom"
import { blockOf, numbersApart, propsAt, totalsApart } from "@airdesign/taste"

export type Broken = {
  readonly invariant: "numbers-follow-data" | "redraw-keeps-hand"
  readonly kind: "printed" | "total" | "changed" | "unmarked" | "fault"
  readonly block: string
}

export type Truth = { readonly every?: number; readonly broken: (found: readonly Broken[]) => void }

export type Redrawn = {
  readonly before: doom.Doom
  readonly after: doom.Doom
  readonly roots: readonly doom.NodeId[]
  readonly own: ReadonlySet<string>
  readonly fault?: true
}

const faulted: Broken = { invariant: "numbers-follow-data", kind: "fault", block: "none" }

function quietly(run: () => unknown, fault: () => unknown = () => undefined): void {
  const lost = () => quietly(fault)
  try {
    Promise.resolve(run()).catch(lost)
  } catch {
    lost()
  }
}

const redrawSample = 20
const layersChecked = 1_500

const cell = (node: doom.NodeId, field: string) => `${node}/${field}`

function picked(key: string, every: number): boolean {
  let hash = 2_166_136_261
  for (let at = 0; at < key.length; at += 1) hash = Math.imul(hash ^ key.charCodeAt(at), 16_777_619)
  return (hash >>> 0) % every === 0
}

const ownCells = (intent: doom.Intent): readonly string[] => {
  if (intent.op === "rebuild")
    return intent.release === undefined ? [] : intent.release.fields.map((field) => cell(intent.release!.node, field))
  const held = intent as { readonly target?: unknown; readonly targets?: unknown }
  const named = [held.target, ...(Array.isArray(held.targets) ? held.targets : [])]
  return named.flatMap((node) => (typeof node === "string" ? [cell(node as doom.NodeId, "*")] : []))
}

export function sampledRedraw(
  once: string,
  before: doom.Doom,
  after: doom.Doom,
  intent: doom.Intent,
  writes: readonly doom.Write[],
  every: number,
): Redrawn | undefined {
  const roots = [
    ...new Set(writes.flatMap((write) => (write.prop === "origin" && write.value !== null ? [write.node] : []))),
  ].filter((root) => picked(`${once}/${root}`, every))
  return roots.length === 0 ? undefined : { before, after, roots, own: new Set(ownCells(intent)) }
}

export function redrawnBy(
  host: { readonly truth?: Truth },
  once: string,
  before: doom.Doom,
  after: doom.Doom,
  intent: doom.Intent,
  writes: readonly doom.Write[],
): Redrawn | undefined {
  try {
    const truth = host.truth
    return truth === undefined
      ? undefined
      : sampledRedraw(once, before, after, intent, writes, truth.every ?? redrawSample)
  } catch {
    return { before, after, roots: [], own: new Set(), fault: true }
  }
}

const kitName = (origin: doom.Props["origin"] | undefined): string | undefined =>
  origin === undefined || origin.block.startsWith("deck/") ? undefined : blockOf(origin.block)?.name

const typedByHand = (node: doom.Node) => Object.keys(doom.handOf(node)).some((field) => field.startsWith("text"))

const fieldOf = (node: doom.Node, field: string): unknown =>
  field
    .split(".")
    .reduce<unknown>((at, key) => (typeof at === "object" && at !== null ? Reflect.get(at, key) : undefined), node)

const wholeOf = (name: string) => name.slice(name.lastIndexOf(" in ") + 4)

function numbersBroken(origin: doom.Props["origin"], layers: readonly doom.Node[]) {
  const drawn = new Map<string, string[]>()
  const parts = new Map<string, number>()
  for (const node of layers) {
    const name = doom.propOf(node, "name")
    if (name === undefined) continue
    const text = doom.propOf(node, "text")
    if (text === undefined) {
      if (doom.propOf(node, "plot") !== undefined && name.includes(" in "))
        parts.set(wholeOf(name), (parts.get(wholeOf(name)) ?? 0) + 1)
      continue
    }
    if (!typedByHand(node)) drawn.set(name, [...(drawn.get(name) ?? []), text.chars])
  }
  const props = propsAt(origin)
  if (numbersApart(props, drawn).length > 0) return "printed" as const
  if (totalsApart(drawn, (whole) => parts.get(whole) ?? 0).length > 0) return "total" as const
  return undefined
}

function handBroken(redrawn: Redrawn, layers: readonly doom.Node[]): Broken["kind"] | undefined {
  for (const node of layers) {
    const was = redrawn.before.nodes.get(node.id)
    if (was === undefined || redrawn.own.has(cell(node.id, "*"))) continue
    for (const field of Object.keys(doom.handOf(was))) {
      if (field === doom.blockMark || redrawn.own.has(cell(node.id, field))) continue
      const kept = doom.handOf(node)[field] === true
      const respun = field === "text.spans" && doom.propOf(was, "text")?.chars !== doom.propOf(node, "text")?.chars
      if (!kept && !respun) return "unmarked"
      if (kept && !doom.sameValue(fieldOf(was, field), fieldOf(node, field))) return "changed"
    }
  }
  return undefined
}

export function redrawBroken(redraws: readonly Redrawn[], most = layersChecked): readonly Broken[] {
  const broken: Broken[] = redraws.some((redrawn) => redrawn.fault === true) ? [faulted] : []
  let read = 0
  for (const redrawn of redraws)
    for (const id of redrawn.roots) {
      const root = redrawn.after.nodes.get(id)
      const origin = doom.propOf(root, "origin")
      const block = kitName(origin)
      if (root === undefined || origin === undefined || block === undefined) continue
      const layers = doom.descendantsOf(redrawn.after, id)
      read += layers.length + 1
      if (read > most) return broken
      try {
        const numbers = numbersBroken(origin, layers)
        if (numbers !== undefined) broken.push({ invariant: "numbers-follow-data", kind: numbers, block })
      } catch {
        broken.push({ invariant: "numbers-follow-data", kind: "fault", block })
      }
      try {
        const hand = handBroken(redrawn, [root, ...layers])
        if (hand !== undefined) broken.push({ invariant: "redraw-keeps-hand", kind: hand, block })
      } catch {
        broken.push({ invariant: "redraw-keeps-hand", kind: "fault", block })
      }
    }
  return broken
}

export function tellRedraws(host: { readonly truth?: Truth }, redraws: readonly Redrawn[]): void {
  if (redraws.length === 0) return
  quietly(
    () => {
      const found = redrawBroken(redraws)
      return found.length === 0 ? undefined : host.truth?.broken(found)
    },
    () => host.truth?.broken([faulted]),
  )
}

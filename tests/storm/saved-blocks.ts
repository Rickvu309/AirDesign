import { removable, usesOf, versionsOf } from "@airdesign/agent"
import * as doom from "@airdesign/doom"
import { placed, slide } from "./deck.js"

const name = "deck/card"
const paint = (v: number) => [{ kind: "solid", color: { var: `accent${String((v % 6) + 1)}` } }]
const entry = (v: number) => `${name}@${String(v)}`

const definition = (v: number) => ({
  definition: name,
  kind: "block",
  v,
  props: {},
  root: { type: "frame", name: "Saved card", props: { fills: paint(v) }, children: [{ type: "shape", name: "Mark" }] },
})

const tree = (v: number, at: number): doom.TreeNode => ({
  type: "frame",
  name: "Saved card",
  props: { box: placed(at), fills: paint(v) as never, origin: { block: name, v, props: {} } },
  children: [{ type: "shape", name: "Mark", props: { box: placed(0) } }],
})

export const holdsSaved = (fold: doom.Doom): boolean =>
  Object.keys(doom.propOf(doom.deckNode(fold), "definitions") ?? {}).length > 0

export const savedRemoval = (fold: doom.Doom): boolean =>
  usesOf(fold, name).layers === 0 && removable(fold, name).length > 0

export function savedIntents(fold: doom.Doom, kind: number, choice: number): readonly doom.Intent[] | string {
  const held = holdsSaved(fold)
  const latest = Math.max(0, ...versionsOf(fold, name))
  if (kind === 2) {
    const v = held ? latest : latest + 1
    const defining: doom.Intent[] = held ? [] : [{ op: "define", entries: { [entry(v)]: definition(v) as never } }]
    return [...defining, { op: "paste", piece: tree(v, 300 + choice), parent: slide }]
  }
  if (savedRemoval(fold))
    return [{ op: "define", entries: Object.fromEntries(removable(fold, name).map((v) => [entry(v), null])) }]
  const v = latest + 1
  const follow = [...fold.nodes.values()].flatMap((node) => {
    const origin = doom.propOf(node, "origin")
    if (origin?.block !== name || !doom.onDeck(fold.nodes, node.id)) return []
    const at = doom.propOf(node, "box")?.x ?? 0
    return [{ target: node.id, base: tree(origin.v ?? 1, at), next: tree(v, at) }]
  })
  const drops = removable(fold, name, new Set(follow.map(({ target }) => target)))
  const entries = { [entry(v)]: definition(v) as never, ...Object.fromEntries(drops.map((old) => [entry(old), null])) }
  return [{ op: "define", entries, follow }]
}

export function savedStep(fold: doom.Doom, kind: number, choice: number, slideFull: boolean) {
  const removing = kind === 3 && savedRemoval(fold)
  const operation = kind === 2 ? "agent place saved block" : removing ? "agent remove saved block" : "agent save block"
  const intents = kind === 2 && slideFull ? "slide full" : savedIntents(fold, kind, choice)
  return { operation, intents, counted: removing ? "saved-remove" : `op-${operation}` }
}

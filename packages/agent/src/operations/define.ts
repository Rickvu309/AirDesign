import * as doom from "@airdesign/doom"

import { refused } from "../answer.js"
import {
  costOf,
  definitionRefused,
  deckName,
  deckOrder,
  removable,
  saveBudget,
  savedFrom,
  slotWords,
  unusedNames,
  usesOf,
  versionsOf,
} from "../deck-define.js"
import { deckPlace, deckRedraw } from "../deck-redraw.js"
import { defineOperation, type OperationContext } from "../operation.js"

type Kept = { readonly target: doom.NodeId; readonly why: string }
type Follow = { readonly target: doom.NodeId; readonly base: doom.TreeNode; readonly next: doom.TreeNode }

const listed = 50

const capNote = (unused: readonly string[]) =>
  `This deck holds ${String(doom.definitionLimits.count)} saved blocks and versions, the most it can, so nothing was saved. ${
    unused.length === 0
      ? "Every one is in use: reuse a block it holds, or save this one in a new deck."
      : `Remove one no layer uses with define({ name, remove: true }): ${unused.join(", ")}.`
  }`

const budgetWords = `${String(saveBudget.layers)} layers and ${String(saveBudget.text)} bytes of words`

const heldIn = (view: doom.Doom) => doom.propOf(doom.deckNode(view), "definitions") ?? {}

function holding(view: doom.Doom, entry: string, value: doom.DeckDefinitions[string]): doom.Doom {
  const deck = doom.deckNode(view)!
  const nodes = new Map(view.nodes).set(deck.id, { ...deck, definitions: { ...heldIn(view), [entry]: value } })
  return { ...view, nodes }
}

async function removed(at: OperationContext, name: string) {
  const uses = usesOf(at.view, name)
  if (uses.layers > 0)
    return at.refuse(
      refused("field", {
        field: "name",
        note: `${name} is used by ${String(uses.layers)} ${uses.layers === 1 ? "layer" : "layers"} on slide ${uses.slides.join(", ")}. Remove those layers or save again, then remove it.`,
      }),
    )
  const gone = removable(at.view, name)
  if (gone.length === 0)
    return at.refuse(refused("field", { field: "name", note: `${name} is not saved in this deck.` }))
  await at.step({ op: "define", entries: Object.fromEntries(gone.map((v) => [doom.definitionKey(name, v), null])) })
  return { removed: name }
}

const overBudget = `One save moves ${budgetWords} at most.`

function followed(at: OperationContext, view: doom.Doom, name: string, v: number) {
  const kept: Kept[] = []
  const follow: Follow[] = []
  let spent = { layers: 0, text: 0 }
  let full = false
  for (const node of deckOrder(at.view, name)) {
    const origin = doom.propOf(node, "origin")!
    if ((origin.v ?? 1) === v) continue
    if (full) {
      kept.push({ target: node.id, why: overBudget })
      continue
    }
    const redraw = at.guarded(node.id)
      ? { note: `A person is changing it, so it stays on v${String(origin.v ?? 1)}.` }
      : deckRedraw(view, origin, {}, v)
    if ("note" in redraw) {
      kept.push({ target: node.id, why: redraw.note })
      continue
    }
    const cost = costOf(redraw.next)
    const next = { layers: spent.layers + cost.layers, text: spent.text + cost.text }
    full = next.layers > saveBudget.layers || next.text > saveBudget.text
    if (full) kept.push({ target: node.id, why: overBudget })
    else {
      spent = next
      follow.push({ target: node.id, ...redraw })
    }
  }
  return { kept, follow, full }
}

function answered(name: string, v: number, view: doom.Doom, moved: ReturnType<typeof followed>) {
  const read = doom.deckParts(heldIn(view)).definition(doom.definitionKey(name, v))
  const kept = moved.kept.slice(0, listed)
  return {
    block: name,
    v,
    props: doom.isInstanceFault(read) ? {} : slotWords(read),
    followed: moved.follow.length,
    ...(kept.length === 0 ? {} : { kept }),
    ...(moved.kept.length > listed ? { keptMore: moved.kept.length - listed } : {}),
    ...(moved.full ? { next: `define({ name: "${name.slice("deck/".length)}" }) moves the next ones.` } : {}),
  }
}

async function moveRest(at: OperationContext, name: string) {
  const v = versionsOf(at.view, name)
    .filter((each) => Object.hasOwn(heldIn(at.view), doom.definitionKey(name, each)))
    .at(-1)
  if (v === undefined)
    return at.refuse(
      refused("field", { field: "target", note: `${name} is not saved in this deck: give target, the frame to save.` }),
    )
  const moved = followed(at, at.view, name, v)
  if (moved.follow.length > 0)
    await at.step({ op: "define", entries: dropped(at, name, v, moved.follow), follow: moved.follow })
  return answered(name, v, at.view, moved)
}

const dropped = (at: OperationContext, name: string, v: number, follow: readonly Follow[]) =>
  Object.fromEntries(
    removable(at.view, name, new Set(follow.map(({ target }) => target)))
      .filter((old) => old !== v)
      .map((old) => [doom.definitionKey(name, old), null]),
  )

export const define = defineOperation({
  name: "define",
  fields: ["name", "target", "slots", "remove"],
  writes: true,
  guide: "kit",
  example:
    'define({ name: "note", target: insert({ parent: slide, kind: "frame", name: "Note", box: { x: 120, y: 300, w: 600, h: 200 } }), slots: {} })',
  run: async (at, { name: raw, target, slots, remove }) => {
    const name = deckName(raw)
    if (typeof name !== "string") return at.refuse(refused("field", name))
    if (remove === true) return removed(at, name)
    if (target === undefined) return moveRest(at, name)
    const root = at.node(target, "target")
    const latest = versionsOf(at.view, name).at(-1) ?? 0
    const saved = savedFrom(at.view, name, latest + 1, root, slots ?? {})
    if ("note" in saved) return at.refuse(refused("field", saved))
    const held = heldIn(at.view)[doom.definitionKey(name, latest)]
    const same = held !== undefined && doom.sameValue(held, { ...saved.definition, v: latest })
    const v = same ? latest : latest + 1
    const entry = doom.definitionKey(name, v)
    const fault = definitionRefused(at.view, [{ prop: doom.definitionWriteKey(entry), value: saved.definition }])
    if (!same && fault !== undefined) return at.refuse(refused("field", { field: "target", note: fault.note }))
    if (!same && Object.keys(heldIn(at.view)).length >= doom.definitionLimits.count)
      return at.refuse(refused("limit", { field: "name", note: capNote(unusedNames(at.view)) }))
    const next = same ? at.view : holding(at.view, entry, saved.definition)
    const one = deckPlace(next, name, {})
    const cost = "note" in one ? { layers: 0, text: 0 } : costOf(one.next)
    if (cost.layers > saveBudget.layers || cost.text > saveBudget.text)
      return at.refuse(
        refused("limit", {
          field: "target",
          note: `${name} draws ${String(cost.layers)} layers and ${String(cost.text)} bytes of words per copy, more than one save can redraw (${budgetWords}). Save a smaller design.`,
        }),
      )
    const moved = followed(at, next, name, v)
    const entries = { ...(same ? {} : { [entry]: saved.definition }), ...dropped(at, name, v, moved.follow) }
    if (Object.keys(entries).length > 0 || moved.follow.length > 0)
      await at.step({ op: "define", entries, follow: moved.follow })
    return answered(name, v, at.view, moved)
  },
})

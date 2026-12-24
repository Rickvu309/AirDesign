import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"
import { nextAt } from "./blocks.js"
import type { Ledger } from "./ledger.js"
import { cell, handLost, isShown, changedFields, type Landing, type Miss, type Finding } from "./rules.js"
import { unbound } from "./bindings-kept.js"

function landingKind(ledger: Ledger, edit: doom.Edit): Landing["kind"] {
  if (ledger.undos.has(edit.once) || edit.runUndo !== undefined) return "undo"
  if (ledger.redraws.has(edit.once)) return "redraw"
  if (ledger.copies.has(edit.once)) return "copy"
  return ledger.restyles.has(edit.once) ? "restyle" : "edit"
}

const propOfField = (field: string) => field.split(".")[0]

export function rebound(after: doom.Doom, missed: Miss) {
  const bound: Readonly<Record<string, string>> = doom.propOf(after.nodes.get(missed.node), "bound") ?? {}
  return Object.keys(bound).some((field) => propOfField(field) === propOfField(missed.field)) ? { kind: "rebound" } : {}
}

export const followsLook = (after: doom.Doom, missed: Miss) =>
  rebound(after, missed).kind === "rebound" && staleOn(after, missed.node, missed.field) === undefined

function staleBindings(fold: doom.Doom) {
  const { theme, size, values } = doom.deckOf(fold)
  return doom
    .staleBindings(fold, variablesOf(theme, size, values))
    .filter((each) => each.wanted !== undefined && isShown(fold, each.node))
}

export const staleIn = (fold: doom.Doom) => staleBindings(fold)[0]

export const staleOn = (fold: doom.Doom, node: doom.NodeId, field: string) =>
  staleBindings(fold).find((each) => each.node === node && propOfField(each.field) === propOfField(field))

export function checkLanding(
  count: (name: string) => void,
  ledger: Ledger,
  edit: doom.Edit,
  rev: number,
  before: doom.Doom,
  after: doom.Doom,
  found: (seen: Omit<Finding, "step">) => void,
) {
  const hand = ledger.hand.get(edit.once) ?? []
  const handCells = new Set(hand.map((write) => cell(write.node, write.prop)))
  const kind = landingKind(ledger, edit)
  const redraw = ledger.redraws.get(edit.once)
  ledger.landings.push({
    once: edit.once,
    rev,
    kind,
    written: new Set(edit.writes.map((write) => cell(write.node, write.prop))),
    hand: handCells,
    ...(redraw === undefined ? {} : { root: redraw.root }),
    detached: detachedBy(before, after),
    ...(edit.author.kind === "agent" && edit.author.run !== undefined ? { run: edit.author.run } : {}),
    ...(edit.runUndo === undefined ? {} : { runUndo: edit.runUndo }),
  })
  if (kind === "undo") return
  if (hand.length > 0) count("check-write-kept")
  const lost = handLost(hand, after)
  const order =
    redraw === undefined ? "same-edit" : ledger.lookFirst.has(edit.once) ? "look-then-data" : "data-then-look"
  if (lost !== undefined)
    found({ rule: "write-kept", kind: order, field: lost.field, detail: `${edit.once}: ${lost.detail}` })
  const source = ledger.copies.get(edit.once)
  if (source !== undefined) count("check-copy-keeps-source")
  const changed = source === undefined ? undefined : sourceChanged(before, after, source)
  if (changed !== undefined)
    found({ rule: "copy-keeps-source", field: changed.field, detail: `${edit.once}: ${changed.detail}` })
  if (redraw !== undefined) {
    count("check-binding-kept")
    const nodes = [redraw.root, ...doom.descendantsOf(before, redraw.root).map((node) => node.id)]
    const drawn = (node: doom.NodeId) =>
      (nextAt(after, redraw.root, node, redraw.next)?.props as { readonly bound?: Record<string, string> } | undefined)
        ?.bound ?? {}
    const loose = unbound(before, after, nodes, handCells, drawn)
    if (loose !== undefined)
      found({
        rule: "binding-kept",
        kind: staleOn(before, loose.node, loose.field) === undefined ? "redraw" : "over-stale-binding",
        field: loose.field,
        detail: `${edit.once}: ${loose.detail}`,
      })
  }
  if (kind === "restyle") {
    count("check-binding-kept")
    const loose = unbound(before, after, before.nodes.keys(), handCells, () => undefined)
    if (loose !== undefined)
      found({
        rule: "binding-kept",
        kind: staleOn(before, loose.node, loose.field) === undefined ? "restyle" : "over-stale-binding",
        field: loose.field,
        detail: `${edit.once}: ${loose.detail}`,
      })
  }
}

export const foldSide = (before: doom.Doom, after: doom.Doom, landed: doom.Landed): readonly doom.Write[] =>
  [...new Set(landed.writes.map((write) => write.node))].flatMap((node) =>
    !doom.sameValue(
      doom.propOf(before.nodes.get(node), "bound") ?? {},
      doom.propOf(after.nodes.get(node), "bound") ?? {},
    ) && !landed.writes.some((write) => write.node === node && write.prop === "bound")
      ? [{ node, prop: "bound", value: doom.propOf(after.nodes.get(node), "bound") ?? null }]
      : [],
  )

function detachedBy(before: doom.Doom, after: doom.Doom): ReadonlySet<doom.NodeId> {
  const detached = new Set<doom.NodeId>()
  for (const [node, value] of before.nodes)
    if (doom.propOf(value, "origin") != null && doom.propOf(after.nodes.get(node), "origin") == null) detached.add(node)
  return detached
}

const placeOnly = (node: doom.Node) => ({ ...node, parent: doom.parentOf(node)?.id ?? null })

function sourceChanged(before: doom.Doom, after: doom.Doom, source: doom.NodeId): Miss | undefined {
  if (!isShown(before, source)) return undefined
  for (const node of [source, ...doom.descendantsOf(before, source).map((each) => each.id)]) {
    if (!isShown(after, node)) return { node, field: "parent", detail: `${node} copied from ${source} no longer shows` }
    const [field] = changedFields(placeOnly(before.nodes.get(node)!), placeOnly(after.nodes.get(node)!))
    if (field !== undefined) return { node, field, detail: `${node} copied from ${source} changed its ${field}` }
  }
  return undefined
}

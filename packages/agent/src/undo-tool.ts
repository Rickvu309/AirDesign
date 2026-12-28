import { catalog, readNamedDeck, runUndoStays, undoStaysNote } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { quote, variablesOf } from "@airdesign/taste"

import { answered, doomRefused, hostRefused, refused, type Answer } from "./answer.js"
import type { DeckHost, RunLog, UndoHost } from "./deck-host.js"
import { deckMeasure } from "./deck-measure.js"
import { cameBack, healBack } from "./heal-back.js"
import { redoRun } from "./redo-tool.js"

const nothingLeft = "Unable to undo. Everything it changed was changed or deleted since."
const undoRefused = "Unable to undo. Something it changed was changed again after its edit."
const undoFailed = "Unable to undo. Check your connection and try again."
const undoTooLarge = "Unable to undo. This run made too many changes."
const undoTooOld = `Unable to undo. This run is more than ${String(doom.limits.undoDays)} days old, and undo reaches back ${String(doom.limits.undoDays)} days.`
const undoneWord = "Undone"
const estimate = doom.measureWith({})

function layerName(fold: doom.Doom, id: doom.NodeId): string {
  const node = fold.nodes.get(id)
  const name = doom.propOf(node, "name")
  if (typeof name === "string" && name.trim() !== "") return quote(name)
  const words = doom.propOf(node, "text")?.chars.split("\n")[0]?.trim() ?? ""
  return words === "" ? quote(id) : quote(words)
}

function editsOf(fold: doom.Doom, logged: RunLog): readonly doom.RunEdit[] | undefined {
  const known = new Map(fold.nodes)
  const edits: doom.RunEdit[] = []
  for (const [index, raw] of logged.edits.entries()) {
    const read = doom.readRunEdit(raw, logged.replaced[index], { ...fold, nodes: known })
    if (doom.isRefusal(read)) return undefined
    for (const write of read.writes)
      if (write.prop === "type" && !known.has(write.node))
        known.set(write.node, { id: write.node, rev: read.rev, type: write.value } as doom.Node)
    edits.push(read)
  }
  return edits
}

const undoneAt = (turn: RunLog["undone"]): number | undefined => {
  const rev = (turn?.edit as { readonly rev?: unknown } | undefined)?.rev
  return typeof rev === "number" ? rev : undefined
}

function positionNodes(fold: doom.Doom, edits: readonly doom.RunEdit[]): readonly doom.NodeId[] {
  const began = edits[0]!.rev
  const replaced = edits.flatMap((edit) => edit.replaced)
  const moved = new Set(replaced.filter(({ key }) => key === "parent").map(({ node }) => node))
  const mayRotate = replaced.some(({ node, key }) => {
    const stamps = fold.revs.get(node)
    return (
      key === "box" && (stamps?.get("type") ?? 0) < began && (moved.has(node) || (stamps?.get("parent") ?? 0) > began)
    )
  })
  if (!mayRotate) return []
  const nodes = new Set<doom.NodeId>()
  for (const { writes } of edits) {
    for (const { node, prop, value } of writes) {
      if (prop === "box") nodes.add(node)
      if (prop !== "parent") continue
      nodes.add(node)
      const parent = doom.props.parent.read(value)
      if (parent !== null && !doom.isRefusal(parent)) nodes.add(parent.id)
    }
  }
  return [...nodes]
}

export async function undoRunTool(raw: unknown, agent: string, once: string, host: DeckHost): Promise<Answer> {
  const named = readNamedDeck(raw)
  if (!named.ok) return refused(named.refusal)
  const parsed = catalog.undo_run.read(raw)
  if (!parsed.ok) return refused(parsed.refusal)
  const result = await host.withUndo(named.deck, (locked) =>
    turnRun(named.deck, parsed.runId, agent, once, locked, parsed.redo === true),
  )
  return "fields" in result ? result : hostRefused(result)
}

async function turnRun(
  deck: Parameters<DeckHost["open"]>[0],
  runId: string,
  agent: string,
  once: string,
  host: UndoHost,
  redo: boolean,
): Promise<Answer> {
  const opened = await host.open(deck)
  if (!opened.ok) return hostRefused(opened)
  const run = opened.fold.runs.get(runId)
  if (run === undefined || run.agent !== agent) return refused("run-fenced", { rev: opened.rev })
  if (redo) return redoRun(opened, runId, run, once, host, (ids) => ids.map((id) => layerName(opened.fold, id)))
  const empty = { deck: opened.deck, rev: opened.rev, runId: runId, kept: [], left: [], waiting: [] }
  if (run.undone) return answered(nothingLeft, { ok: false, reason: "nothing", ...empty })
  const logged = await host.run(opened.deck, runId)
  if (!logged.ok)
    return answered(logged.refusal === "size" ? undoTooLarge : logged.refusal === "expired" ? undoTooOld : undoFailed, {
      ok: false,
      reason: "failed",
      refusal: logged.refusal,
      ...empty,
    })
  const own = editsOf(opened.fold, logged)
  if (own === undefined || own.length === 0) return answered(nothingLeft, { ok: false, reason: "nothing", ...empty })
  const edits = await doom.pastUndone(opened.fold, own, {
    read: async (past) => {
      const log = await host.run(opened.deck, past)
      const read = log.ok ? editsOf(opened.fold, log) : undefined
      return read === undefined || !log.ok ? undefined : { edits: read, undone: undoneAt(log.undone) }
    },
  })
  const nodes = positionNodes(opened.fold, edits)
  const started = nodes.length === 0 ? undefined : await host.positionsAt?.(opened.deck, edits[0]!.rev - 1, nodes)
  const owned = await host.undoRevs(opened.deck, agent)
  const undoable = { run: edits, started }
  const by: doom.UndoBy = {
    author: { kind: "agent", id: agent, run: runId, ...(run.name === "" ? {} : { name: run.name }) },
    once,
    measure: estimate,
    owned,
    runUndo: { run: runId, undone: true },
    variables: variablesOf,
  }
  const estimated = doom.undo(opened.fold, undoable, by)
  const measured =
    !doom.isRefusal(estimated) && doom.mayLeaveDeck(opened.fold, estimated.edit.writes)
      ? await deckMeasure(host, [opened.fold, estimated.after])
      : undefined
  const turned =
    measured === undefined ? estimated : doom.undo(opened.fold, undoable, { ...by, measure: measured.measure })
  if (doom.isRefusal(turned))
    return answered(undoRefused, {
      ok: false,
      reason: "refused",
      refusal: doomRefused(turned).fields.refusal,
      ...empty,
    })
  const who = run.name === "" ? "An agent" : run.name
  const names = (ids: readonly doom.NodeId[]) => ids.map((id) => layerName(opened.fold, id))
  const { later = [] } = runUndoStays(edits, turned, opened.fold, owned)
  const kept = names(turned.kept.filter((node) => !later.includes(node)))
  const note = undoStaysNote(who, {
    kept,
    later: later.map((id) => layerName(turned.after, id)),
    left: names(turned.left),
    waiting: names(turned.waiting),
  })
  const body = {
    deck: opened.deck,
    rev: opened.rev,
    runId: runId,
    kept: [...new Set([...turned.kept, ...later])],
    left: turned.left,
    waiting: turned.waiting,
  }
  if (turned.edit.writes.length === 0)
    return [...turned.kept, ...turned.left, ...turned.waiting].length === 0
      ? answered(nothingLeft, { ok: false, reason: "nothing", ...empty })
      : answered(note, { ok: false, reason: "left", ...body })
  const landed = await host.edit(opened.deck, turned.edit)
  if (!landed.ok) {
    return answered(undoRefused, { ok: false, reason: "refused", refusal: hostRefused(landed).fields.refusal, ...body })
  }
  const back = cameBack(turned.after, turned.edit.writes)
  const stale = doom.healWrites(turned.after, variablesOf, back).length > 0
  const healed = stale ? await host.open(opened.deck) : undefined
  if (healed?.ok === true) await healBack(host, healed, back, turned.edit)
  return answered(note === "" ? undoneWord : `${undoneWord}. ${note}`, {
    ok: true,
    ...body,
    deck: landed.deck,
    rev: landed.rev,
  })
}

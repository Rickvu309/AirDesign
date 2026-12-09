import { callTool, type DeckHost } from "@airdesign/agent"
import { readDeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import type { DoomRemote } from "@airdesign/live"
import { startRules, variablesOf } from "@airdesign/taste"
import { intentWrites, restyle } from "./blocks.js"
import { deckName, layers } from "./deck.js"
import { marked, type Ledger } from "./ledger.js"
import { handsOf, isShown, type Finding } from "./rules.js"

const agent = "aira"
const estimate = doom.measureWith({})

function hostOf(server: DoomRemote): DeckHost {
  const id = readDeckId(deckName)
  if (!id.ok) throw new Error("The storm deck has no id.")
  const open = async () => {
    const opened = await server.open({ deck: deckName })
    return opened.ok ? { ok: true as const, deck: id.deck, rev: opened.fold.rev, fold: opened.fold } : opened
  }
  const host = {
    admit: async () => ({ ok: true }),
    open,
    edit: async (_deck: unknown, edit: doom.Edit) => {
      const landed = await server.edit({ deck: deckName, edit })
      return landed.ok ? { ok: true, deck: id.deck, rev: landed.rev } : landed
    },
    run: async (_deck: unknown, run: string) => server.run!({ deck: deckName, run }),
    measure: estimate,
    withUndo: async (_deck: unknown, undo: (locked: unknown) => Promise<unknown>) =>
      undo({
        ...host,
        undoRevs: async () => {
          const log = await server.since({ deck: deckName, rev: 0 })
          const edits = log.ok ? (log.edits as doom.Landed[]) : []
          return new Set(
            edits.flatMap((edit) =>
              edit.author.kind === "agent" && edit.author.id === agent && edit.runUndo?.undone === true
                ? [edit.rev]
                : [],
            ),
          )
        },
      }),
  }
  return host as unknown as DeckHost
}

const boundTarget = (fold: doom.Doom, changes: (node: doom.Node) => boolean) =>
  layers(fold)
    .filter((id) => isShown(fold, id))
    .map((id) => fold.nodes.get(id)!)
    .find((node) => doom.propOf(node, "bound") !== undefined && changes(node))

export async function agentUndoProbe(
  server: DoomRemote,
  ledger: Ledger,
  note: (line: string) => void,
): Promise<Omit<Finding, "step"> | undefined> {
  const opened = await server.open({ deck: deckName })
  if (!opened.ok || server.run === undefined) return undefined
  const fold = opened.fold
  const switched = restyle(fold, 0)
  if (switched.op !== "variables" || switched.theme === undefined) return undefined
  const { size, values } = doom.deckOf(fold)
  const moved = new Set(doom.staleBindings(fold, variablesOf(switched.theme, size, values)).map(({ node }) => node))
  const target = boundTarget(fold, (node) => moved.has(node.id))
  if (target === undefined) return void note("-- probe agent undo: no bound layer the switch changes")
  const bound = doom.propOf(target, "bound")
  let made = 0
  const send = async (run: string, writes: readonly doom.Write[]) => {
    const at = await server.open({ deck: deckName })
    if (!at.ok) return false
    const once = `probe-${run}-${String((made += 1))}`
    const author = { kind: "agent" as const, id: agent, run }
    const landing = doom.land(at.fold, writes, {
      author,
      once,
      measure: estimate,
      starts: startRules,
      variables: variablesOf,
      phase: "start",
    })
    if (doom.isRefusal(landing)) return false
    marked(ledger, once, { hand: handsOf(at.fold, writes) })
    return (await server.edit({ deck: deckName, edit: landing.edit })).ok
  }
  note(`-- probe agent undo: delete ${target.id}, switch style, undo the delete on the server`)
  if (!(await send("probe-delete", [{ node: target.id, prop: "parent", value: null }]))) return undefined
  const before = await server.open({ deck: deckName })
  if (!before.ok) return undefined
  const look = intentWrites(before.fold, switched, () => doom.nodeId("probe:1"))
  if (look === undefined || !(await send("probe-look", look))) return undefined
  const undone = await callTool(
    "airdesign_undo_run",
    { deck: deckName, runId: "probe-delete" },
    { agent, mint: () => "probe-mint", once: "probe-undo" },
    hostOf(server),
  )
  if (undone.fields.ok !== true) return void note(`-- probe agent undo -> ${JSON.stringify(undone.fields)}`)
  const after = await server.open({ deck: deckName })
  if (!after.ok) return undefined
  const back = new Set([target.id, ...doom.descendantsOf(after.fold, target.id).map((node) => node.id)])
  const deck = doom.deckOf(after.fold)
  const stale = doom
    .staleBindings(after.fold, variablesOf(deck.theme, deck.size, deck.values))
    .find((each) => back.has(each.node))
  if (stale !== undefined)
    return {
      rule: "run-undo-look",
      field: stale.field,
      detail: `the agent's undo brought ${stale.node} back with ${stale.field} at ${JSON.stringify(stale.value)}, bound to ${stale.name} at ${JSON.stringify(stale.wanted)}`,
    }
  const kept = doom.propOf(after.fold.nodes.get(target.id), "bound")
  if (!doom.sameValue(kept, bound))
    return {
      rule: "run-undo-look",
      field: "bound",
      detail: `the agent's undo brought ${target.id} back bound to ${JSON.stringify(kept)}, not ${JSON.stringify(bound)}`,
    }
  return undefined
}

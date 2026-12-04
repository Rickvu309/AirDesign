import { askedOncesLimit, heldNodesLimit } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import type { Queued } from "./doom-queue.js"

export type OpenAsk = { readonly onces?: string[]; readonly after?: number; readonly held?: string[] }

function namedIn(value: unknown, into: Set<string>): void {
  if (Array.isArray(value)) for (const each of value) namedIn(each, into)
  else if (typeof value === "object" && value !== null)
    for (const [key, each] of Object.entries(value)) {
      if ((key === "node" || key === "id") && doom.readNodeId(each) !== undefined) into.add(each as string)
      else namedIn(each, into)
    }
}

export function writtenNodes(writes: readonly unknown[]): Set<string> {
  const named = new Set<string>()
  namedIn(writes, named)
  return named
}

function heldOf(queue: readonly Queued[], fold: doom.Doom | undefined, extra: Iterable<string>): OpenAsk {
  const held = writtenNodes(queue.map(({ edit }) => edit.writes))
  for (const node of extra) held.add(node)
  if (fold !== undefined) for (const [node, value] of fold.nodes) if (!doom.isLive(value)) held.add(node)
  return held.size > heldNodesLimit ? {} : { held: [...held] }
}

function oncesOf(queue: readonly Queued[], after: doom.Rev | undefined): OpenAsk {
  const names = new Set<string>()
  for (const { edit, after: bases, afterRead } of queue)
    for (const once of [edit.once, ...bases, ...(afterRead ?? [])]) if (once !== null) names.add(once)
  if (names.size > askedOncesLimit) return {}
  return { onces: [...names], ...(after === undefined ? {} : { after }) }
}

export function openAsk(
  queue: readonly Queued[],
  held?: { readonly fold: doom.Doom; readonly after: doom.Rev; readonly extra?: Iterable<string> },
): OpenAsk {
  return { ...oncesOf(queue, held?.after), ...heldOf(queue, held?.fold, held?.extra ?? []) }
}

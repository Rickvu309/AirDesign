import { type DeckDefinitions, readDefinitionKey } from "../model/index.js"

import { type Definition, type InstanceFault, type Parts, instanceLimits } from "./definition.js"
import { readDefinition } from "./read-definition.js"

export type DeckParts = {
  readonly parts: Parts
  readonly definition: (entry: string) => Definition | InstanceFault
}

type Read = Map<string, Definition | InstanceFault>

const reads = new WeakMap<DeckDefinitions, WeakMap<Parts | typeof noParts, Read>>()
const noParts: Parts = () => undefined

const unknown = (entry: string): InstanceFault => ({
  refused: "definition",
  field: entry,
  expect: { code: "known-part" },
})

function cacheOf(definitions: DeckDefinitions, ours: Parts): Read {
  let byParts = reads.get(definitions)
  if (byParts === undefined) reads.set(definitions, (byParts = new WeakMap()))
  let read = byParts.get(ours)
  if (read === undefined) byParts.set(ours, (read = new Map()))
  return read
}

export function deckParts(definitions: DeckDefinitions | undefined, ours: Parts = noParts): DeckParts {
  const read: Read = definitions === undefined ? new Map() : cacheOf(definitions, ours)
  const reading: string[] = []
  let memo: Read | undefined
  const definition = (entry: string): Definition | InstanceFault => {
    const done = read.get(entry) ?? memo?.get(entry)
    if (done !== undefined) return done
    const raw = definitions !== undefined && Object.hasOwn(definitions, entry) ? definitions[entry] : undefined
    if (raw === undefined || readDefinitionKey(entry) === undefined || reading.includes(entry)) return unknown(entry)
    if (reading.length > instanceLimits.depth)
      return { refused: "definition", field: entry, expect: { code: "depth", most: instanceLimits.depth } }
    const outer = memo === undefined
    if (outer) memo = new Map()
    reading.push(entry)
    const found = readDefinition(raw, parts)
    reading.pop()
    if (outer) {
      memo = undefined
      read.set(entry, found)
    } else memo!.set(entry, found)
    return found
  }
  const parts: Parts = (name) => {
    if (!name.startsWith("deck/")) return ours(name)
    const found = definition(name)
    return "refused" in found ? undefined : found
  }
  return { parts, definition }
}

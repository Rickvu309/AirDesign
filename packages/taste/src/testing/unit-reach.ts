import type { Variables } from "@airdesign/doom"
import { BlockPropertyError } from "../tree/index.js"
import { definitionNamed } from "../catalog/index.js"
import { filesDir, fs, nodePath } from "../variables/index.js"
import { kitFor } from "../parts/index.js"
import { variableLayersOf, variablesOf } from "../variables/index.js"
import { sheetVariantsOf } from "./cards.js"
import { partSamples } from "./part-samples/index.js"
import { sampleOf } from "./samples.js"
import { drawUnit, type Look, looks, samplesOf, type Unit, units } from "./units.js"

export type Uses = {
  readonly parts: ReadonlyMap<string, ReadonlySet<string>>
  readonly variables: ReadonlyMap<string, ReadonlySet<string>>
}

function watched(variables: Variables, reads: { current: Set<string> }): () => void {
  const saved = Object.getOwnPropertyDescriptors(variables)
  for (const [key, { value }] of Object.entries(saved))
    Object.defineProperty(variables, key, {
      configurable: true,
      enumerable: true,
      get: () => {
        reads.current.add(key)
        return value
      },
    })
  return () => {
    for (const [key, descriptor] of Object.entries(saved)) Object.defineProperty(variables, key, descriptor)
  }
}

function placedParts(unit: string, look: Look, into: Set<string>): void {
  const variables = variablesOf(look.theme, look.format.size)
  const used = (part: string) => into.add(part)
  const [kind, name] = unit.split("/") as [string, string]
  if (kind === "part") {
    into.add(name)
    partSamples[name]?.(kitFor({ name: "Sample" }, { theme: look.theme, variables, used }))
    return
  }
  const definition = definitionNamed(name)
  if (kind !== "block" || definition === undefined) return
  const kit = kitFor(definition, { theme: look.theme, variables, used })
  for (const variant of sheetVariantsOf(name))
    for (const form of definition.forms)
      try {
        definition.build(sampleOf(name, variant), kit, form)
      } catch (error) {
        if (!(error instanceof BlockPropertyError)) throw error
      }
}

export function unitUses(
  chosen: readonly Look[] = looks(),
  drawn: (unit: Unit, data: readonly unknown[]) => void = () => {},
): Uses {
  const placed = new Map<string, Set<string>>()
  const readBy = new Map<string, Set<string>>()
  const reads = { current: new Set<string>() }
  const objects = new Set(chosen.map((look) => variablesOf(look.theme, look.format.size)))
  const restores = [...objects].map((variables) => watched(variables, reads))
  try {
    for (const unit of units()) {
      const into = new Set<string>()
      reads.current = new Set()
      for (const look of chosen) {
        placedParts(unit.id, look, into)
        drawn(
          unit,
          samplesOf(unit).map((sample) => drawUnit(unit, look, sample).data),
        )
      }
      if (unit.kind === "block" || unit.kind === "part") placed.set(unit.id, into)
      for (const name of reads.current) readBy.set(name, (readBy.get(name) ?? new Set()).add(unit.id))
    }
  } finally {
    restores.forEach((restore) => restore())
  }
  return { parts: placed, variables: readBy }
}

const aliases = /\{([^{}]+)\}/g

export function variablesOfFile(file: string): readonly string[] | undefined {
  const at = /^(?:packages\/taste\/)?files\/variables\/(by-part\/[^/]+|by-need\/[^/]+|renamed)\.json$/.exec(file)
  if (at === null) return undefined
  const raw = JSON.parse(
    fs().readFileSync(nodePath().join(filesDir(), "variables", `${at[1]!}.json`), "utf8"),
  ) as Record<string, unknown>
  const own = at[1]!.startsWith("by-need/")
    ? Object.values(raw).flatMap((layer) => Object.keys(layer as object))
    : Object.keys(raw)
  const dependents = new Map<string, Set<string>>()
  for (const look of looks())
    for (const layer of variableLayersOf(look.theme, look.format.size))
      for (const [name, value] of Object.entries(layer))
        for (const [, used] of JSON.stringify(value).matchAll(aliases))
          dependents.set(used!, (dependents.get(used!) ?? new Set()).add(name))
  const reached = new Set(own)
  const queue = [...own]
  while (queue.length > 0)
    for (const next of dependents.get(queue.shift()!) ?? [])
      if (!reached.has(next)) {
        reached.add(next)
        queue.push(next)
      }
  return [...reached].sort()
}

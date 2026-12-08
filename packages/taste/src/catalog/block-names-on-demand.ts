import { dataBlock, inNeed } from "../families/kit/index.js"
import type { Need } from "../variables/index.js"
import type { definitions } from "./block-list.js"
import { blockLoaders, bundledBlocks } from "./block-loaders.js"
import { nameNow } from "./block-renames.js"

export { isRetired } from "./block-renames.js"

type Definition = (typeof definitions)[number]

const definitionIn = (name: string, module: object): Definition => {
  if ("default" in module) return dataBlock(module.default)
  const found = Object.values(module).find(
    (value): value is Definition =>
      typeof value === "object" && value !== null && "build" in value && "name" in value && value.name === name,
  )
  if (found === undefined) throw new Error(`The ${name} block's file exports no block named ${name}`)
  return found
}

const loaderOf = new Map(
  Object.entries(blockLoaders).flatMap(([need, loaders]) =>
    Object.entries(loaders).map(([name, load]) => [
      name,
      async (): Promise<Definition> => inNeed(need as Need, [definitionIn(name, await load())])[0]!,
    ]),
  ),
)
const loaded = new Map<string, Definition>(
  Object.entries(bundledBlocks).map(([name, [need, definition]]) => [name, inNeed(need, [definition])[0]!]),
)
const loading = new Map<string, Promise<void>>()

export const blockDefinitions: ReadonlyMap<string, Definition> = loaded

export function definitionNamed(name: string): Definition | undefined {
  const now = nameNow(name)
  if (now === null) return undefined
  const found = loaded.get(now)
  if (found === undefined && loaderOf.has(now)) throw new Error(`The ${now} block has not loaded yet`)
  return found
}

export function unloadedBlocks(names: Iterable<string>): readonly string[] {
  const wanted = new Set<string>()
  for (const name of names) {
    const now = nameNow(name)
    if (now !== null && loaderOf.has(now) && !loaded.has(now)) wanted.add(now)
  }
  return [...wanted]
}

function load(name: string): Promise<void> {
  const running = loading.get(name)
  if (running !== undefined) return running
  const job = loaderOf.get(name)!()
    .then((definition) => {
      loaded.set(name, definition)
    })
    .finally(() => loading.delete(name))
  loading.set(name, job)
  return job
}

export async function loadBlocks(names: Iterable<string>): Promise<void> {
  await Promise.all(unloadedBlocks(names).map(load))
}

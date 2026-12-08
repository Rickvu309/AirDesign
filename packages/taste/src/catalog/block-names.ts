import { definitions } from "./block-list.js"
import { nameNow } from "./block-renames.js"

export { isRetired } from "./block-renames.js"

type Definition = (typeof definitions)[number]

export const blockDefinitions: ReadonlyMap<string, Definition> = new Map(
  definitions.map((definition) => [definition.name, definition]),
)

export function definitionNamed(name: string): Definition | undefined {
  const now = nameNow(name)
  return now === null ? undefined : blockDefinitions.get(now)
}

export function unloadedBlocks(_names: Iterable<string>): readonly string[] {
  return []
}

export function loadBlocks(_names: Iterable<string>): Promise<void> {
  return Promise.resolve()
}

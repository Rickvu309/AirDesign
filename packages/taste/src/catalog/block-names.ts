import shipped from "../../files/blocks/names.json" with { type: "json" }
import { definitions } from "./block-list.js"

type Definition = (typeof definitions)[number]

export const blockDefinitions: ReadonlyMap<string, Definition> = new Map(
  definitions.map((definition) => [definition.name, definition]),
)

const shippedNames: Readonly<Record<string, string | null>> = shipped

const nameNow = (name: string) => (Object.hasOwn(shippedNames, name) ? shippedNames[name]! : name)

export const isRetired = (name: string) => nameNow(name) === null

export function definitionNamed(name: string): Definition | undefined {
  const now = nameNow(name)
  return now === null ? undefined : blockDefinitions.get(now)
}

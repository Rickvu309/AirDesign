import type { Props } from "@airdesign/doom"
import { BlockPropertyError, spellingDistance } from "../tree/index.js"
import type { definitions } from "./block-list.js"
import { blockDefinitions, definitionNamed, isRetired } from "./block-names.js"

type Definition = (typeof definitions)[number]

export function savedProps({ savedDefaults }: Definition, origin: Props["origin"]): Readonly<Record<string, unknown>> {
  return savedDefaults === undefined ? origin.props : { ...savedDefaults, ...origin.props }
}

function closestBlocks(name: string): readonly string[] {
  const ranked = [...blockDefinitions.values()]
    .map((each) => ({ name: each.name, distance: spellingDistance(name, each.name) }))
    .sort((left, right) => left.distance - right.distance || (left.name < right.name ? -1 : 1))
  const best = ranked[0]!.distance
  return ranked
    .slice(0, 2)
    .filter(({ distance }) => distance <= best + 1)
    .map((each) => each.name)
}

const kitSkill = 'airdesign_read_skill({ name: "kit" }) lists every block.'

export function definitionOf(name: unknown): Definition {
  const definition = typeof name === "string" ? definitionNamed(name) : undefined
  if (definition !== undefined) return definition
  if (typeof name !== "string" || name === "") throw new BlockPropertyError("block", `Name a block. ${kitSkill}`)
  if (isRetired(name))
    throw new BlockPropertyError(
      "block",
      `The ${name} block was retired, so it cannot be redrawn. Its layers stay on the slide and take edits as layers. To redraw this content, delete it and insert another block. ${kitSkill}`,
    )
  throw new BlockPropertyError(
    "block",
    `No block has that name. The closest spelling is ${closestBlocks(name).join(" or ")}. ${kitSkill}`,
  )
}

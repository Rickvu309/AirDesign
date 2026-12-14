import { shapes as city } from "./families/city/index.js"
import { shapes as cloth } from "./families/cloth/index.js"
import { shapes as creatures } from "./families/creatures/index.js"
import { shapes as elements } from "./families/elements/index.js"
import { shapes as marks } from "./families/effects/index.js"
import { shapes as face } from "./families/face/index.js"
import { shapes as hair } from "./families/hair/index.js"
import { shapes as ink } from "./families/ink/index.js"
import { shapes as machines } from "./families/machines/index.js"
import { shapes as nature } from "./families/nature/index.js"
import { shapes as props } from "./families/props/index.js"
import { shapes as construction } from "./families/shapes/index.js"
import { found, placed, type ShapeDef } from "./families/shapes/index.js"

type Registry = Readonly<Record<string, ShapeDef>>

export function joinedShapes(...packs: readonly Registry[]): Registry {
  const all: Record<string, ShapeDef> = {}
  for (const pack of packs)
    for (const [kind, def] of Object.entries(pack)) {
      if (Object.hasOwn(all, kind))
        throw new Error(kind + " is a shape in both " + all[kind]!.category + " and " + def.category)
      all[kind] = def
    }
  return all
}

const registry = joinedShapes(
  construction,
  marks,
  cloth,
  face,
  machines,
  nature,
  elements,
  city,
  hair,
  ink,
  props,
  creatures,
)

export const shape = (asked: unknown, from: Registry = registry) => placed(from, asked)

export const shapes = (query: string, category?: string, most = 12, from: Registry = registry) =>
  found(from, query, category, most)

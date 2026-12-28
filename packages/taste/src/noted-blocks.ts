import { type Doom, type NodeId, type Props, deckOf, descendantsOf, propOf, sameValue } from "@airdesign/doom"

import {
  BlockPropertyError,
  type BlockNote,
  CallBudgetError,
  noteKey,
  notesKept,
  notesOf,
  withinBudget,
} from "./tree/index.js"
import { definitionNamed } from "./catalog/index.js"
import { savedProps } from "./catalog/block-lookup.js"
import { kitFor } from "./parts/index.js"
import { variablesOf } from "./variables/index.js"

export type BlockAdvisory = { readonly node: NodeId; readonly code: BlockNote["code"]; readonly says: string }

type Look = ReturnType<typeof deckOf>
type Held = { readonly look: Look; readonly notes: readonly BlockNote[] }

const held = new WeakMap<Props["origin"], Held>()

function notesAt(origin: Props["origin"], look: Look): readonly BlockNote[] {
  const built = notesKept(noteKey(origin.block, origin.props))
  if (built !== undefined) return built
  const known = held.get(origin)
  if (known !== undefined && sameValue(known.look, look)) {
    if (known.look !== look) held.set(origin, { look, notes: known.notes })
    return known.notes
  }
  const definition = definitionNamed(origin.block)
  if (definition === undefined) return []
  const variables = variablesOf(look.theme, look.size, look.values)
  const kit = kitFor(definition, { theme: look.theme, variables })
  const form = origin.form !== undefined && definition.forms.includes(origin.form) ? origin.form : definition.forms[0]
  let notes: readonly BlockNote[] = []
  try {
    notes = notesOf(() =>
      withinBudget(definition.name, () =>
        definition.build(savedProps(definition, origin), kit, form, undefined, undefined, true),
      ),
    )
  } catch (error) {
    if (error instanceof CallBudgetError) return []
    if (!(error instanceof BlockPropertyError)) throw error
  }
  held.set(origin, { look, notes })
  return notes
}

export function blockNotes(doom: Doom, slides: readonly NodeId[]): readonly BlockAdvisory[] {
  const look = deckOf(doom)
  return slides.flatMap((slide) =>
    descendantsOf(doom, slide).flatMap((node) => {
      const origin = propOf(node, "origin")
      if (origin === undefined || propOf(node, "hidden") === true) return []
      return notesAt(origin, look).map(({ field, code, note }) => ({
        node: node.id,
        code,
        says: `${origin.block} ${field}: ${note}`,
      }))
    }),
  )
}

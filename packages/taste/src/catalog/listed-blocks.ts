import { resolveVariables, type Theme, type Variables } from "@airdesign/doom"

import { jobsOf } from "../families/kit/index.js"
import { kitFor } from "../parts/index.js"
import { baseVariables, newDeckTheme } from "../variables/index.js"
import { guideOf } from "./block-guide.js"
import type { definitions } from "./block-list.js"
import { resolvedMinimum } from "./block-minimums.js"
import { blockDefinitions, definitionNamed } from "./block-names.js"
import { isOffered } from "./block-renames.js"

type Definition = (typeof definitions)[number]

let defaultVariables: Variables | undefined
const defaults = () => (defaultVariables ??= resolveVariables([baseVariables]).variables)

type Listed = ReturnType<typeof computeListed>

function computeListed(definition: Definition, variables: Variables, theme: Theme) {
  const { name, need, purpose, layout, fills, forms, props, variants, variantProps } = definition
  const kit = kitFor(definition, { theme, variables })
  const minimum = (form: string, raw?: unknown) => resolvedMinimum(definition.minimumOf(form, kit, raw), variables)
  return {
    name,
    offered: isOffered(name),
    need,
    jobs: jobsOf(definition.evidence),
    purpose,
    layout,
    ...(fills === undefined ? {} : { fills }),
    ...(definition.advice === undefined ? {} : { advice: definition.advice }),
    minimum: minimum(forms.at(-1)!),
    forms: forms.map((form) => ({ form, minimum: minimum(form) })),
    props: Object.fromEntries(
      Object.entries(props).map(([key, { type, default: value }]) => [key, { type, default: value }]),
    ),
    variants,
    variantMinimums: variantProps.map(({ variant, props }) => ({
      variant,
      props,
      minimum: minimum(forms.at(-1)!, props),
    })),
  }
}

type ListedCache = { readonly byName: Map<string, Listed>; all?: readonly Listed[] }
const listedByVariables = new WeakMap<Variables, WeakMap<Theme, ListedCache>>()

function listedCacheFor(variables: Variables, theme: Theme): ListedCache {
  let byTheme = listedByVariables.get(variables)
  if (byTheme === undefined) listedByVariables.set(variables, (byTheme = new WeakMap()))
  let cache = byTheme.get(theme)
  if (cache === undefined) byTheme.set(theme, (cache = { byName: new Map() }))
  return cache
}

function listed(definition: Definition, variables: Variables, theme: Theme): Listed {
  const cache = listedCacheFor(variables, theme)
  let found = cache.byName.get(definition.name)
  if (found === undefined) {
    found = computeListed(definition, variables, theme)
    cache.byName.set(definition.name, found)
  }
  return found
}

export function blocks(variables: Variables = defaults(), theme = newDeckTheme) {
  const cache = listedCacheFor(variables, theme)
  cache.all ??= [...blockDefinitions.values()].map((definition) => listed(definition, variables, theme))
  return [...cache.all]
}

export function blockOf(name: string, variables: Variables = defaults(), theme = newDeckTheme) {
  const definition = definitionNamed(name)
  return definition === undefined ? undefined : listed(definition, variables, theme)
}

export function blockGuide(name: string) {
  const definition = definitionNamed(name)
  return definition === undefined ? undefined : guideOf(definition, defaults(), kitFor)
}

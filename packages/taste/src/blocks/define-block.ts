import type { Doom, Props, Resolved, Variables } from "@airdesign/doom"
import { type Schema, type Values, readProps } from "../block-props.js"
import { checkLayout, type LayoutFrame, type PartNode, type TemplateNode } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import type { Need } from "./needs.js"

type Measure = `{${string}}`
export type Minimum = { readonly w: Measure | number; readonly h?: Measure | number }
export type Room = Partial<Pick<Props["box"], "w" | "h">>
export type Laid = { readonly doom: Doom; readonly drawn: Resolved; readonly variables: Variables }

function withCurrentNames(raw: unknown, renamed: Readonly<Record<string, string>> = {}): unknown {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw
  const given: Record<string, unknown> = { ...raw }
  for (const [old, current] of Object.entries(renamed)) {
    if (!Object.hasOwn(given, old)) continue
    if (!Object.hasOwn(given, current)) given[current] = given[old]
    delete given[old]
  }
  return given
}

export function defineBlock<const S extends Schema, const F extends string = "default">(definition: {
  readonly name: string
  readonly need: Need
  readonly purpose: string
  readonly guidance?: string
  readonly layout: "plot" | "grid" | "graph" | "sequence"
  readonly fills?: "slide"
  readonly minimum: Minimum | Readonly<Record<F, Minimum>> | ((props: Values<S>, form: F, kit: Kit) => Minimum)
  readonly props: S
  readonly renamed?: Readonly<Record<string, keyof S & string>>
  readonly variants: readonly string[]
  readonly forms?: readonly [F, ...F[]]
  readonly build: (props: Values<S>, kit: Kit, form: F) => LayoutFrame | PartNode
  readonly advice?: string
  readonly bodyWidthAdvice?: { readonly field: keyof S & string; readonly note: string }
  readonly fit?: (laid: Laid) => void
}) {
  const forms: readonly string[] = definition.forms ?? ["default"]
  const minimumFor = (form: string, props: Values<S>, kit: Kit): Minimum => {
    const { minimum } = definition
    if (typeof minimum === "function") return minimum(props, form as F, kit)
    return "w" in minimum ? minimum : (minimum as Readonly<Record<string, Minimum>>)[form]!
  }
  const defaults = readProps(definition.name, definition.props, {})
  const variantProps = definition.variants.map((variant) => {
    const selectors = Object.entries(definition.props).filter(([, property]) => property.options?.includes(variant))
    if (selectors.length !== 1) throw new Error(`${definition.name}: variant ${variant} needs one property selector`)
    const [field] = selectors[0]!
    return { variant, props: { [field]: variant } }
  })
  return {
    ...definition,
    forms,
    variantProps,
    minimumOf(form: string, kit: Kit, raw?: unknown): Minimum {
      const props = raw === undefined ? defaults : readProps(definition.name, definition.props, raw)
      return minimumFor(form, props, kit)
    },
    build(raw: unknown, kit: Kit, form = forms[0]!) {
      const props = readProps(definition.name, definition.props, withCurrentNames(raw, definition.renamed))
      const drawn = definition.build(props, kit, form as F)
      if (drawn.type !== "frame") throw new Error(`${definition.name}: a block's root is a frame`)
      checkLayout(drawn)
      const { props: placed = {} } = drawn
      const { sizing } = placed
      if (typeof sizing !== "object") throw new Error(`${definition.name}: a block's root sets its sizing`)
      const { w, h } = minimumFor(form, props, kit)
      const least = { minW: sizing.minW ?? w, ...(h === undefined ? {} : { minH: h }) }
      const frame: TemplateNode = { ...drawn, props: { ...placed, sizing: { ...sizing, ...least } } }
      return { frame, props }
    },
  }
}

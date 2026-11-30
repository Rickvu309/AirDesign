import type { Doom, Props, Resolved, Variables } from "@airdesign/doom"
import { type Schema, type Values, readProps } from "../block-props.js"
import { checkLayout, type LayoutFrame, type PartNode, type TemplateNode } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import type { Need } from "./needs.js"

export type Minimum = { readonly w: number; readonly h?: number }
export type Room = Partial<Pick<Props["box"], "w" | "h">>
export type Laid = { readonly doom: Doom; readonly drawn: Resolved; readonly variables: Variables }

export function defineBlock<const S extends Schema, const F extends string = "default">(definition: {
  readonly name: string
  readonly need: Need
  readonly purpose: string
  readonly guidance?: string
  readonly layout: "plot" | "grid" | "graph" | "sequence"
  readonly fills?: "slide"
  readonly minimum: Minimum | Readonly<Record<F, Minimum>> | ((props: Values<S>) => Minimum)
  readonly props: S
  readonly variants: readonly string[]
  readonly forms?: readonly [F, ...F[]]
  readonly build: (props: Values<S>, kit: Kit, form: F) => LayoutFrame | PartNode
  readonly advice?: string
  readonly fit?: (laid: Laid) => void
}) {
  const forms: readonly string[] = definition.forms ?? ["default"]
  const minimumFor = (form: string, props: Values<S>): Minimum => {
    const { minimum } = definition
    if (typeof minimum === "function") return minimum(props)
    return "w" in minimum ? minimum : (minimum as Readonly<Record<string, Minimum>>)[form]!
  }
  const defaults = readProps(definition.name, definition.props, {})
  const minimumOf = (form: string): Minimum => minimumFor(form, defaults)
  return {
    ...definition,
    forms,
    minimumOf,
    minimum: minimumOf(forms.at(-1)!),
    build(raw: unknown, kit: Kit, form = forms[0]!) {
      const props = readProps(definition.name, definition.props, raw)
      const drawn = definition.build(props, kit, form as F)
      if (drawn.type !== "frame") throw new Error(`${definition.name}: a block's root is a frame`)
      checkLayout(drawn)
      const { props: placed = {} } = drawn
      const { sizing } = placed
      if (typeof sizing !== "object") throw new Error(`${definition.name}: a block's root sets its sizing`)
      const { w, h } = minimumFor(form, props)
      const least = { minW: w, ...(h === undefined ? {} : { minH: h }) }
      const frame: TemplateNode = { ...drawn, props: { ...placed, sizing: { ...sizing, ...least } } }
      return { frame, props }
    },
  }
}

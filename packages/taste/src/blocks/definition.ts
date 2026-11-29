import { type Schema, type Values, readProps } from "../block-props.js"
import { checkLayout, type LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/definition.js"

export function defineBlock<const S extends Schema>(definition: {
  readonly name: string
  readonly need: string
  readonly layout: "plot" | "grid" | "graph" | "sequence"
  readonly props: S
  readonly variants: readonly string[]
  readonly build: (props: Values<S>, kit: Kit) => LayoutFrame
}) {
  return {
    ...definition,
    build(raw: unknown, kit: Kit) {
      const props = readProps(definition.name, definition.props, raw)
      const frame = definition.build(props, kit)
      checkLayout(frame)
      return { frame, props }
    },
  }
}

import type { Theme, TreeNode, Variables } from "@airdesign/doom"
import { type Schema, type Values, readProps } from "../block-props.js"
import { checkLayout, type LayoutFrame, type PartNode } from "../block-tree.js"
import type { Kit } from "../parts/definition.js"

export function defineBlock<const S extends Schema, const F extends string = "default">(definition: {
  readonly name: string
  readonly need: string
  readonly guidance?: string
  readonly layout: "plot" | "grid" | "graph" | "sequence"
  readonly props: S
  readonly variants: readonly string[]
  readonly forms?: readonly [F, ...F[]]
  readonly build: (props: Values<S>, kit: Kit, form: F) => LayoutFrame | PartNode
  readonly fit?: (tree: TreeNode, theme: Theme, variables: Variables) => void
}) {
  const forms: readonly string[] = definition.forms ?? ["default"]
  return {
    ...definition,
    forms,
    build(raw: unknown, kit: Kit, form = forms[0]!) {
      const props = readProps(definition.name, definition.props, raw)
      const frame = definition.build(props, kit, form as F)
      if (frame.type !== "frame") throw new Error(`${definition.name}: a block's root is a frame`)
      checkLayout(frame)
      return { frame, props }
    },
  }
}

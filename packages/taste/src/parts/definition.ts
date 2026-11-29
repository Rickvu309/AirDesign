import { type emphasis, type Schema, type Values, readProps } from "../block-props.js"
import { checkLayout, type LayoutFrame, type markPart, type TemplateNode } from "../block-tree.js"

type PartSchema = Schema & { readonly emphasis: typeof emphasis }

export type Kit = {
  readonly part: (name: string, props?: Readonly<Record<string, unknown>>) => ReturnType<typeof markPart>
}

type Details<S extends PartSchema, Settings> = {
  readonly name: string
  readonly group: string
  readonly props: S
  readonly variants: readonly string[]
  readonly settings: Settings
}

type Simple<S extends PartSchema, Settings> = Details<S, Settings> & {
  readonly tier: "simple"
  readonly build: (props: Values<S>, settings: Settings) => TemplateNode
}

type Compound<S extends PartSchema, Settings> = Details<S, Settings> & {
  readonly tier: "compound"
  readonly build: (props: Values<S>, settings: Settings, kit: Kit) => LayoutFrame | ReturnType<Kit["part"]>
}

export function definePart<const S extends PartSchema, const Settings>(
  definition: Simple<S, Settings> | Compound<S, Settings>,
) {
  return {
    ...definition,
    build(raw: unknown, kit: Kit): TemplateNode {
      const props = readProps(definition.name, definition.props, raw)
      if (definition.tier === "simple") return definition.build(props, definition.settings)
      const tree = definition.build(props, definition.settings, kit)
      checkLayout(tree)
      return tree
    },
  }
}

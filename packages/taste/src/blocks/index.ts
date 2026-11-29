import type { Props, Theme, TreeNode } from "@airdesign/doom"
import { BlockPropertyError } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { kitFor } from "../parts/index.js"
import { bindingProblem, resolveProps } from "../pieces.js"
import { variablesOf } from "../variables.js"
import { bar } from "./bar.js"
import { column } from "./column.js"
import { comparison } from "./comparison.js"
import { driverEquation } from "./driver-equation.js"
import { kpi } from "./kpi.js"
import { shareBox } from "./share-box.js"
import { statement } from "./statement.js"
import { timeline } from "./timeline.js"
import { twoByTwo } from "./two-by-two.js"

const definitions = [bar, column, comparison, driverEquation, kpi, shareBox, statement, timeline, twoByTwo]
const registered: ReadonlyMap<string, (typeof definitions)[number]> = new Map(
  definitions.map((definition) => [definition.name, definition]),
)

export function blocks() {
  return definitions.map(({ name, need, layout, props, variants }) => ({
    name,
    need,
    layout,
    props: Object.fromEntries(
      Object.entries(props).map(([key, { type, default: value }]) => [key, { type, default: value }]),
    ),
    variants,
  }))
}

export function partsOf(name: string): readonly string[] {
  const definition = registered.get(name)
  if (definition === undefined) return []
  const used = new Set<string>()
  definition.build(
    {},
    kitFor(definition, (part) => used.add(part)),
  )
  return [...used]
}

function resolved(node: TemplateNode, bind: (name: string, field: readonly string[]) => unknown): TreeNode {
  const children = node.children ?? []
  const names = new Set(children.map((child) => child.name))
  if (names.has("") || names.size !== children.length) throw new Error(`${node.name}: give each child a unique name`)
  return {
    type: node.type,
    name: node.name,
    props: resolveProps(node.props ?? {}, bind) as NonNullable<TreeNode["props"]>,
    ...(node.children === undefined ? {} : { children: children.map((child) => resolved(child, bind)) }),
  }
}

export function block(
  name: unknown,
  raw: unknown,
  { theme, size }: { readonly theme: Theme; readonly size: Props["size"] },
  previous?: Props["origin"]["props"],
): TreeNode {
  const definition = typeof name === "string" ? registered.get(name) : undefined
  if (definition === undefined)
    throw new BlockPropertyError(
      "block",
      `Choose a block from the kit skill: ${definitions.map((each) => each.name).join(", ")}.`,
    )
  const kit = kitFor(definition)
  const variables = variablesOf(theme, size)
  const input =
    previous === undefined || typeof raw !== "object" || raw === null || Array.isArray(raw)
      ? raw
      : { ...previous, ...raw }
  const { frame, props } = definition.build(input, kit)
  const tree = resolved(frame, (key, field) => {
    if (field.join(".") === "text.chars") return `{${key}}`
    const problem = bindingProblem(key, field)
    if (problem !== undefined) throw new Error(`${definition.name} ${field.join(".")}: ${problem}`)
    const value = variables[key]
    if (value === undefined) throw new Error(`${definition.name} names ${key}, which is not defined`)
    return value
  })
  return { ...tree, props: { ...tree.props, origin: { block: definition.name, props } } }
}

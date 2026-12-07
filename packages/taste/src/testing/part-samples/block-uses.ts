import { partNamesOf, type TemplateNode } from "../../block-tree.js"
import { blockDefinitions } from "../../blocks/index.js"
import { sampleOf } from "../samples.js"
import type { PartSamples } from "./sample.js"

type BlockUse = { readonly block: string; readonly props?: Readonly<Record<string, unknown>> }

const relations = [
  { from: "Start a return", to: "Check eligibility", kind: "include" },
  { from: "Book a pickup", to: "Ship a return", kind: "extend", condition: "Parcel over 20 kg" },
  { from: "Text a receipt", to: "Refund a return", kind: "extend" },
]

export const blockUses: Readonly<Record<string, BlockUse>> = {
  "bpmn-pool": { block: "bpmn-process" },
  "bpmn-symbol": { block: "bpmn-process" },
  bracket: {
    block: "layers",
    props: {
      ...sampleOf("layers"),
      groups: [{ name: "Run by the platform team", from: "Data", to: "Infrastructure" }],
    },
  },
  classifier: { block: "class-diagram" },
  "dfd-symbol": { block: "data-flow" },
  "git-commit": { block: "git-graph" },
  "git-tag": { block: "git-graph" },
  "state-notation": { block: "state-machine" },
  "state-outline": { block: "state-machine" },
  "state-transition": { block: "state-machine" },
  "uml-actor": { block: "use-case" },
  "uml-condition": { block: "use-case", props: { ...sampleOf("use-case"), relations } },
  "uml-end": { block: "class-diagram" },
  "uml-goal": { block: "use-case" },
  "uml-subject": { block: "use-case" },
  "value-axis": { block: "column" },
}

const placedByParent = ["plot", "graph", "cell"]

type End = { readonly node?: string }
type Geometry = { readonly kind?: string; readonly start?: End; readonly end?: End }

const joinsOf = (node: TemplateNode): readonly string[] => {
  const geometry = node.props?.geometry as Geometry | undefined
  const own =
    geometry?.kind === "line" ? [geometry.start?.node, geometry.end?.node].filter((end) => end !== undefined) : []
  return [...own, ...(node.children ?? []).flatMap(joinsOf)]
}

function pathsIn(root: TemplateNode): ReadonlyMap<TemplateNode, readonly TemplateNode[]> {
  const paths = new Map<TemplateNode, readonly TemplateNode[]>()
  const visit = (node: TemplateNode, above: readonly TemplateNode[]) => {
    const path = [...above, node]
    paths.set(node, path)
    for (const child of node.children ?? []) visit(child, path)
  }
  visit(root, [])
  return paths
}

function smallestHolder(root: TemplateNode, part: string): TemplateNode {
  const paths = pathsIn(root)
  const uses = [...paths.keys()].filter((node) => partNamesOf(node).includes(part))
  if (uses.length === 0) throw new Error(`${part} draws in no layer of its block`)
  const joined = new Set(uses.flatMap(joinsOf))
  const held = [...uses, ...[...paths.keys()].filter((node) => joined.has(node.name))].map((node) => {
    const path = paths.get(node)!
    const layout = path.at(-2)?.props?.layout
    const inPlot = typeof layout === "object" && (layout.mode === "plot" || layout.mode === "graph")
    const placed = inPlot || Object.keys(node.props ?? {}).some((key) => placedByParent.includes(key))
    return placed ? path.slice(0, -1) : path
  })
  let depth = 0
  while (held.every((path) => path.length > depth + 1 && path[depth + 1] === held[0]![depth + 1])) depth += 1
  const holder = held[0]![depth]!
  const props = Object.fromEntries(Object.entries(holder.props ?? {}).filter(([key]) => !placedByParent.includes(key)))
  return { ...holder, props }
}

export const blockUseSamples =
  (part: string, { block, props }: BlockUse): PartSamples =>
  (kit) => {
    const definition = blockDefinitions.get(block)
    if (definition === undefined) throw new Error(`${part}: no block is named ${block}`)
    const { frame } = definition.build(props ?? sampleOf(block), kit, definition.forms[0])
    return [{ props: { block }, node: smallestHolder(frame, part) }]
  }

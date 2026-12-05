import { counts, filled, items, text } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import type { ends, tips } from "../parts/uml-end.js"
import { defineBlock } from "./define-block.js"
import { flat, networkRules } from "./network.js"

const limits = counts({ classifiers: 6, links: 7, columns: 3, standard: 2, rows: 2, compactMembers: 4, members: 5 })
const advice = "Keep the classifiers that explain the behaviour, or split the diagram by code subject."
const alternative = "Use entity-relationship for attributes-only records with plain associations."
const { named, joined, refuse } = networkRules("class-diagram", advice)

const relations = {
  association: { mark: null, label: "Association" },
  generalisation: { mark: "triangle", label: "Generalisation" },
  realisation: { mark: "triangle", label: "Realisation" },
  composition: { mark: "filled diamond", label: "Composition" },
  aggregation: { mark: "hollow diamond", label: "Shared aggregation" },
} satisfies Record<string, { mark: (typeof ends)[number] | null; label: string }>

type Relation = keyof typeof relations
type Direction = (typeof tips)[number]
type Point = { readonly x: number; readonly y: number }

const across = (direction: Direction) => direction === "right" || direction === "left"
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const
const fill = { w: "fill", h: "hug" } as const
const hug = { w: "hug", h: "hug" } as const
const signature = /^[+\-#~][\p{L}_][\p{L}\p{N}_]*\(([^()\r\n]*)\)\s*(?::\s*\S[^()\r\n]*)?$/u
const typedParameter = /^(?:(?:in|out|inout)\s+)?[\p{L}_][\p{L}\p{N}_]*\s*:\s*[\p{L}_]/u

function hasSignature(operation: string): boolean {
  const matched = signature.exec(operation)
  if (matched === null) return false
  const parameters = matched[1]?.trim() ?? ""
  if (parameters === "") return true
  const closing: string[] = []
  let from = 0
  for (const [at, char] of parameters.split("").entries()) {
    if (char === "<" || char === "[") closing.push(char === "<" ? ">" : "]")
    if ((char === ">" || char === "]") && closing.pop() !== char) return false
    if (char !== "," || closing.length !== 0) continue
    if (!typedParameter.test(parameters.slice(from, at).trim())) return false
    from = at + 1
  }
  return closing.length === 0 && typedParameter.test(parameters.slice(from).trim())
}
const members = (lines: string) =>
  lines
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)

function relationKind(value: string | undefined): Relation {
  switch (value?.trim().toLowerCase()) {
    case undefined:
    case "":
    case "association":
      return "association"
    case "generalisation":
    case "generalization":
      return "generalisation"
    case "realisation":
    case "realization":
      return "realisation"
    case "composition":
      return "composition"
    case "shared aggregation":
    case "aggregation":
      return "aggregation"
    default:
      return refuse("links", "use association, generalisation, realisation, composition or shared aggregation")
  }
}

function marker(kit: Kit, name: string, kind: Relation, direction: Direction, { x, y }: Point): Child[] {
  const { mark } = relations[kind]
  if (mark === null) return []
  const length = kit.number("{part.uml-end.length}")
  const breadth = kit.number("{part.uml-end.breadth}")
  return [
    kit.part(
      "uml-end",
      { name, mark, tip: direction },
      {
        absolute: true,
        box: box(x, y, across(direction) ? length : breadth, across(direction) ? breadth : length),
      },
    ),
  ]
}

function shaft(kit: Kit, name: string, from: string, to: string, kind: Relation, direction: Direction): Child {
  return kit.part("branch", {
    name,
    from,
    to,
    direction,
    route: "straight",
    weight: "cardinality",
    dash: kind === "realisation" ? "dash" : "solid",
  })
}

function endPosition(kit: Kit, direction: Direction, width: number, height: number): Point {
  const length = kit.number("{part.uml-end.length}")
  const halfBreadth = kit.number("{part.uml-end.breadth}") / 2
  switch (direction) {
    case "right":
      return { x: -length, y: height / 2 - halfBreadth }
    case "left":
      return { x: width, y: height / 2 - halfBreadth }
    case "down":
      return { x: width / 2 - halfBreadth, y: -length }
    case "up":
      return { x: width / 2 - halfBreadth, y: height }
  }
}

function operationLines(kit: Kit, operation: string, width: number): readonly string[] {
  if (kit.labelSize(operation, "caption").w <= width) return [operation]
  const spaces = operation.split(/(?<=, )|(?<=\))(?=\s*:)/u)
  const rows: string[] = []
  let line = ""
  for (const space of spaces) {
    if (line !== "" && kit.labelSize(line + space, "caption").w > width) {
      rows.push(line.trimEnd())
      line = "\u00a0\u00a0" + space.trimStart()
    } else line += space
  }
  return [...rows, line.trimEnd()]
}

function compartment(kit: Kit, name: string, lines: readonly string[]): Child {
  const inset = "{space.250}"
  const place = {
    sizing: fill,
    layout: {
      mode: "column",
      gap: 0,
      padding: {
        t: "{space.075}",
        r: inset,
        b: "{space.075}",
        l: inset,
      },
      align: "top-left",
    },
    children: lines.map((line, index) =>
      kit.part("label", {
        name: `${name} ${String(index + 1)}`,
        text: line,
        size: "caption",
      }),
    ),
  } satisfies Parameters<Kit["part"]>[2]
  return kit.part("rule", { name }, place)
}

function key(kit: Kit, kinds: readonly Relation[], aliases: string, visibility: readonly string[]): Child {
  const entries = kinds.map((kind): LayoutFrame => {
    const name = `Key ${relations[kind].label}`
    const w = kit.number("{sizing.classDiagram.keyLine}")
    const h = kit.number("{part.uml-end.breadth}")
    const end = `${name} end`
    const start = `${name} start`
    const anchor = (anchorName: string, x: number): LayoutFrame => ({
      type: "frame",
      name: anchorName,
      props: { box: box(x, 0, 0, h), sizing: fixed },
      children: [],
    })
    const mark = marker(kit, end, kind, "right", { x: w - kit.number("{part.uml-end.length}"), y: 0 })
    return {
      type: "frame",
      name,
      props: {
        sizing: hug,
        layout: { mode: "row", gap: "{space.150}", padding: flat, align: "center-left" },
      },
      children: [
        {
          type: "frame",
          name: `${name} sample`,
          props: { box: box(0, 0, w, h), sizing: fixed },
          children: [
            anchor(start, 0),
            ...(mark.length === 0 ? [anchor(end, w)] : mark),
            shaft(kit, `${name} stroke`, start, end, kind, "right"),
          ],
        },
        kit.part(
          "label",
          { name: `${name} label`, text: relations[kind].label, size: "caption", fit: "hug" },
          { sizing: hug },
        ),
      ],
    }
  })
  return {
    type: "frame",
    name: "Notation key",
    props: { sizing: fill, layout: { mode: "column", gap: "{space.075}", padding: flat, align: "top-left" } },
    children: [
      {
        type: "frame",
        name: "Relationship key",
        props: {
          sizing: fill,
          layout: { mode: "row", gap: "{space.250}", padding: flat, align: "center-left", wrap: true },
        },
        children: entries,
      },
      kit.part("label", { name: "Classifier key", text: visibility.join(" · "), size: "caption", emphasis: "muted" }),
      ...(aliases.trim() === ""
        ? []
        : [kit.part("label", { name: "Type aliases", text: aliases.trim(), size: "caption" })]),
    ],
  }
}

const samples = [
  { name: "PaymentSession", attributes: "-total: Money", operations: "+start(): Attempt" },
  { name: "PaymentMethod", kind: "interface", operations: "+charge(sum: Money): Receipt" },
  { name: "Attempt", attributes: "-state: Status", operations: "+finish(receipt: Receipt)" },
  { name: "CardPayment", attributes: "-token: CardToken", operations: "+charge(sum: Money): Receipt" },
]
const sampleLinks = [
  { from: "PaymentMethod", to: "PaymentSession", kind: "aggregation" },
  { from: "Attempt", to: "PaymentSession", kind: "composition" },
  { from: "CardPayment", to: "PaymentMethod", kind: "realisation" },
]

function columnsOf(count: number, kit: Kit): number {
  const capacity = kit.number("{sizing.classDiagram.columns}")
  return count === limits.columns || count > limits.standard * limits.rows ? capacity : limits.standard
}

const minimumHeight = (count: number, columns: number) =>
  count <= columns ? "{sizing.classDiagram.minimum.h}" : "{sizing.classDiagram.twoRowsMinimum}"

export const classDiagram = defineBlock({
  name: "class-diagram",
  need: "explain",
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show which code classes and interfaces own, inherit or implement behaviour.",
  guidance:
    "Give each classifier a name, optional kind (class or interface), and newline-delimited attributes and operations. Write operations as +find(id: AccountId): Account, using + public, - private, # protected or ~ package. Give at least one operation and one typed link. Links run from specialist to general classifier, implementation to interface, or part to whole. Use generalisation, realisation, composition, aggregation or association. Order neighbouring classifiers left to right and then top to bottom. Connect adjacent boxes only. Put short type aliases and their meanings in aliases.",
  advice,
  layout: "graph",
  minimum: ({ classifiers }, _, kit) => ({
    w:
      columnsOf(classifiers.length, kit) === limits.columns
        ? "{sizing.classDiagram.wideMinimum}"
        : "{sizing.classDiagram.minimum.w}",
    h: minimumHeight(classifiers.length, columnsOf(classifiers.length, kit)),
  }),
  props: {
    heading: filled("Payment sessions own each attempt"),
    classifiers: items(["name"], samples, { min: 2, max: limits.classifiers }, ["kind", "attributes", "operations"]),
    links: items(["from", "to"], sampleLinks, { min: 0, max: limits.links }, ["kind"]),
    aliases: text(""),
  },
  variants: [],
  build: ({ heading, classifiers, links, aliases }, kit) => {
    const columns = columnsOf(classifiers.length, kit)
    const rows = Math.ceil(classifiers.length / columns)
    if (rows > limits.rows) refuse("classifiers", "use at most four classifiers on a 4:3 slide")
    const limit = rows > 1 ? limits.compactMembers : limits.members
    const width = kit.number("{sizing.classDiagram.classifier}")
    const bay = kit.number("{sizing.classDiagram.bay}")
    const inset = kit.number("{space.250}")
    const compartmentInset = kit.number("{space.075}")
    const inner = width - inset * 2
    const nodes = named(
      "classifiers",
      classifiers.map(({ name, kind = "class", attributes = "", operations = "" }, at) => {
        if (kind !== "class" && kind !== "interface") refuse("classifiers", `use class or interface for "${name}"`)
        const fields = members(attributes)
        const signatures = members(operations)
        if (signatures.some((operation) => !hasSignature(operation)))
          refuse(
            "classifiers",
            `give "${name}" operation signatures with visibility, such as +find(id: AccountId): Account. ${alternative}`,
          )
        const methods = signatures.flatMap((operation) => operationLines(kit, operation, inner))
        if (fields.length + methods.length > limit)
          refuse("classifiers", `give "${name}" at most ${String(limit)} member lines including continuations`)
        const col = at % columns
        const row = Math.floor(at / columns)
        const keyword = kind === "interface"
        const heights = (words: readonly string[]) =>
          words.reduce((height, line) => height + kit.labelSize(line, "caption", inner).h, 0)
        const height =
          kit.labelSize(name, "body2", inner).h +
          heights(keyword ? ["«interface»"] : []) +
          heights(fields) +
          heights(methods) +
          (1 + Number(fields.length > 0) + Number(methods.length > 0)) * compartmentInset * 2
        return { name, keyword, fields, signatures, methods, col, row, height }
      }),
    )
    const typedLinks = links.map((link) => ({ ...link, kind: relationKind(link.kind) }))
    if (
      ![...nodes.values()].some(({ methods }) => methods.length > 0) ||
      !typedLinks.some(({ kind }) => kind !== "association")
    )
      refuse(
        "classifiers",
        `show an operation signature with visibility and at least one typed UML relationship. ${alternative}`,
      )
    const edges = joined(typedLinks, nodes)
    const heights = Array.from({ length: rows }, (_, row) =>
      Math.max(
        kit.number("{sizing.classDiagram.minClassifierHeight}"),
        ...[...nodes.values()].filter((node) => node.row === row).map(({ height }) => Math.ceil(height)),
      ),
    )
    const pairs = new Set<string>()
    const marks = new Map<string, Child[]>()
    const connections = edges.map(({ from, to, kind, name }) => {
      const a = nodes.get(from)!
      const b = nodes.get(to)!
      const dx = b.col - a.col
      const dy = b.row - a.row
      if (Math.abs(dx) + Math.abs(dy) !== 1)
        refuse("links", `put "${from}" and "${to}" next to each other within a row or column`)
      const pair = [from, to].sort().join("\n")
      if (pairs.has(pair)) refuse("links", `show one relationship between "${from}" and "${to}"`)
      pairs.add(pair)
      const direction: Direction = dx > 0 ? "right" : dx < 0 ? "left" : dy > 0 ? "down" : "up"
      const end = `Classifier: ${b.key}`
      const marked = `End: ${name}`
      const drawings = marker(kit, marked, kind, direction, endPosition(kit, direction, width, heights[b.row]!))
      marks.set(to, [...(marks.get(to) ?? []), ...drawings])
      return shaft(
        kit,
        `Relation: ${name}`,
        `Classifier: ${a.key}`,
        drawings.length === 0 ? end : marked,
        kind,
        direction,
      )
    })
    const cards = [...nodes.values()].map(({ name, key, row, col, keyword, fields, methods }) =>
      kit.part(
        "classifier",
        { name: `Classifier: ${key}` },
        {
          box: box(col * (width + bay), row === 0 ? 0 : heights[0]! + bay, width, heights[row]!),
          sizing: fixed,
          layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
          children: [
            {
              type: "frame",
              name: `Name: ${key}`,
              props: {
                sizing: fill,
                layout: {
                  mode: "column",
                  gap: 0,
                  padding: { t: compartmentInset, r: inset, b: compartmentInset, l: inset },
                  align: "top-left",
                },
              },
              children: [
                ...(keyword
                  ? [
                      kit.part("label", {
                        name: "Interface keyword",
                        text: "«interface»",
                        size: "caption",
                        emphasis: "muted",
                      }),
                    ]
                  : []),
                kit.part("label", { name: "Classifier name", text: name, size: "subheading" }),
              ],
            },
            ...(fields.length === 0 ? [] : [compartment(kit, `Attributes: ${key}`, fields)]),
            ...(methods.length === 0 ? [] : [compartment(kit, `Operations: ${key}`, methods)]),
            ...(marks.get(name) ?? []),
          ],
        },
      ),
    )
    const kinds = [...new Set(edges.map(({ kind }) => kind))]
    const visible = [...nodes.values()].flatMap(({ fields, signatures }) => [...fields, ...signatures])
    const visibility = [
      "Box rows: name, attributes, operations",
      ...([...nodes.values()].some(({ keyword }) => keyword) ? ["«interface» = contract"] : []),
      ...[
        ["+", "public"],
        ["-", "private"],
        ["#", "protected"],
        ["~", "package"],
      ].flatMap(([mark, meaning]) => (visible.some((line) => line.startsWith(mark!)) ? [`${mark} ${meaning}`] : [])),
    ]
    const graphWidth = columns * width + (columns - 1) * bay
    const graphHeight = heights.reduce((sum, h) => sum + h, (rows - 1) * bay)
    return {
      type: "frame",
      name: "Class diagram",
      props: {
        box: {
          ...box(0, 0, 0, 0),
          w: "{layout.region.body.w}",
          h: minimumHeight(classifiers.length, columns),
        },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "column",
          gap: 0,
          padding: { ...flat, l: "{space.700}", r: "{space.700}" },
          align: "top-center",
        },
      },
      children: [
        {
          type: "frame",
          name: "Class diagram content",
          props: {
            box: box(0, 0, graphWidth, 0),
            sizing: { w: "fixed", h: "hug" },
            layout: { mode: "column", gap: "{space.200}", padding: flat, align: "top-left" },
          },
          children: [
            kit.part("header", { name: "Heading", text: heading, size: "small" }),
            {
              type: "frame",
              name: "Classifiers",
              props: { box: box(0, 0, graphWidth, graphHeight), sizing: fixed },
              children: [...cards, ...connections],
            },
            key(kit, kinds, aliases, visibility),
          ],
        },
      ],
    }
  },
})

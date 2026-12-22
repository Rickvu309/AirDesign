import { pastMost, counts, filled, items, names, text, quote, advise } from "../../../tree/index.js"
import { type Child, columnFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import type { ends, tips } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, graphFills, networkRules, routeOf } from "../../../families/graphs/index.js"

const growth = { level: "{sizing.graphs.fill.level}", step: "{sizing.graphs.typeStep}" } as const

const limits = counts({
  classifiers: 6,
  links: 7,
  columns: 3,
  standard: 2,
  rows: 2,
  compactMembers: 4,
  members: 5,
  pair: 2,
})
const advice = "Keep the classifiers that explain the behaviour, or split the diagram by code subject."
const alternative = "Use entity-relationship for attributes-only records with plain associations."
const { named, joined, refuse } = networkRules("class-diagram", advice)

const relations = {
  association: { mark: null },
  generalisation: { mark: "triangle" },
  realisation: { mark: "triangle" },
  composition: { mark: "filled diamond" },
  aggregation: { mark: "hollow diamond" },
} satisfies Record<string, { mark: (typeof ends)[number] | null }>

type Relation = keyof typeof relations
type Direction = (typeof tips)[number]
type Point = { readonly x: number; readonly y: number }

const across = (direction: Direction) => direction === "right" || direction === "left"
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const
const fill = { w: "fill", h: "hug" } as const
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

type Emphasis = "default" | "emphasised"

function marker(
  kit: Kit,
  name: string,
  kind: Relation,
  direction: Direction,
  { x, y }: Point,
  emphasis: Emphasis,
): Child[] {
  const { mark } = relations[kind]
  if (mark === null) return []
  const length = kit.number("{part.uml-end.length}")
  const breadth = kit.number("{part.uml-end.breadth}")
  return [
    kit.part(
      "uml-end",
      { name, mark, tip: direction, emphasis },
      {
        absolute: true,
        box: box(x, y, across(direction) ? length : breadth, across(direction) ? breadth : length),
      },
    ),
  ]
}

function shaft(
  kit: Kit,
  name: string,
  from: string,
  to: string,
  kind: Relation,
  direction: Direction,
  emphasis: Emphasis,
): Child {
  return kit.part("branch", {
    name,
    from,
    to,
    direction,
    emphasis,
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
  if (kit.labelSize(operation, "body2").w <= width) return [operation]
  const spaces = operation.split(/(?<=, )|(?<=\))(?=\s*:)/u)
  const rows: string[] = []
  let line = ""
  for (const space of spaces) {
    if (line !== "" && kit.labelSize(line + space, "body2").w > width) {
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
        t: "{space.150}",
        r: inset,
        b: "{space.150}",
        l: inset,
      },
      align: "top-left",
    },
    children: lines.map((line, index) =>
      kit.part("label", {
        name: `${name} ${String(index + 1)}`,
        text: line,
        size: "body2",
      }),
    ),
  } satisfies Parameters<Kit["part"]>[2]
  return kit.part("rule", { name }, place)
}

const samples = [
  { name: "PaymentSession", attributes: "-total: Money", operations: "+start(): Attempt" },
  { name: "Attempt", attributes: "-state: Status", operations: "+finish(receipt: Receipt)" },
  { name: "PaymentMethod", kind: "interface", operations: "+charge(sum: Money): Receipt" },
  { name: "CardPayment", attributes: "-token: CardToken", operations: "+charge(sum: Money): Receipt" },
]
const sampleLinks = [
  { from: "Attempt", to: "PaymentSession", kind: "composition", label: "owns" },
  { from: "PaymentMethod", to: "PaymentSession", kind: "aggregation" },
  { from: "CardPayment", to: "PaymentMethod", kind: "realisation" },
]

function columnsOf(count: number, kit: Kit): number {
  const capacity = kit.number("{sizing.classDiagram.columns}")
  return count > limits.standard * limits.rows ? capacity : limits.standard
}

const minimumHeight = (count: number, columns: number) =>
  count <= columns ? "{sizing.classDiagram.minimum.h}" : "{sizing.classDiagram.twoRowsMinimum}"

export const classDiagram = defineBlock({
  name: "class-diagram",
  evidence: ["Code classes and how they relate"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show which code classes and interfaces own, inherit or implement behaviour.",
  guidance:
    "Give each classifier a name, optional kind (class or interface), and newline-delimited attributes and operations. Write operations as +find(id: AccountId): Account, using + public, - private, # protected or ~ package. Give at least one operation and one typed link. Links run from specialist to general classifier, implementation to interface, or part to whole. Use generalisation, realisation, composition, aggregation or association. Order neighbouring classifiers left to right and then top to bottom. Connect adjacent boxes only. A link may carry a short label, such as owns. Path names the two classifiers of the relationship to light; it defaults to the first link, and an empty path lights nothing. Put short type aliases and their meanings in aliases.",
  advice,
  layout: "graph",
  fitWidth: true,
  minimum: ({ classifiers }, _, kit) => ({
    w:
      columnsOf(classifiers.length, kit) === limits.columns
        ? "{sizing.classDiagram.wideMinimum}"
        : "{sizing.classDiagram.minimum.w}",
    h: minimumHeight(classifiers.length, columnsOf(classifiers.length, kit)),
  }),
  props: {
    heading: filled("Payment sessions own each attempt"),
    classifiers: items(["name"], samples, { min: 2, max: limits.classifiers, deferMax: true }, [
      "kind",
      "attributes",
      "operations",
    ]),
    links: items(["from", "to"], sampleLinks, { min: 0, max: limits.links, deferMax: true }, ["kind", "label"]),
    aliases: text(""),
    path: names(["Attempt", "PaymentSession"], { min: 0, max: limits.pair }, "the two classifiers to light, or none"),
  },
  savedDefaults: { path: [] },
  fill: (_, kit) =>
    graphFills(kit, ["{sizing.classDiagram.rankGap}", "{sizing.classDiagram.minClassifierHeight}"], growth),
  variants: [],
  build: ({ heading, classifiers, links, aliases, path }, kit, _form, room) => {
    const columns = columnsOf(classifiers.length, kit)
    const rows = Math.ceil(classifiers.length / columns)
    pastMost("classifiers", classifiers.length, columns * limits.rows, {
      things: "classifiers",
      reads: "a slide this wide",
      fix: advice,
    })
    pastMost("links", links.length, limits.links, { things: "links", reads: "one class diagram", fix: advice })
    const limit = rows > 1 ? limits.compactMembers : limits.members
    const rankGap = kit.number("{sizing.classDiagram.rankGap}")
    const least = kit.number(
      columns === limits.columns ? "{sizing.classDiagram.wideMinimum}" : "{sizing.classDiagram.minimum.w}",
    )
    const body = Math.max(
      least,
      Math.min(room ?? kit.number("{layout.region.body.w}"), kit.number("{layout.region.body.w}")),
    )
    const widest = kit.number("{sizing.classDiagram.classifier}")
    const bay = Math.max(
      kit.number("{sizing.classDiagram.bay}"),
      Math.min(kit.number("{sizing.classDiagram.wideBay}"), (body - columns * widest) / Math.max(1, columns - 1)),
    )
    const width = Math.floor((body - (columns - 1) * bay) / columns)
    const nameSize = (row: number) => (row === 0 && rows > 1 ? "heading" : "heading-compact")
    const inset = kit.number("{space.250}")
    const compartmentInset = kit.number("{space.150}")
    const inner = width - inset * 2
    const nodes = named(
      "classifiers",
      classifiers.map(({ name, kind = "class", attributes = "", operations = "" }, at) => {
        if (kind !== "class" && kind !== "interface") refuse("classifiers", `use class or interface for ${quote(name)}`)
        const fields = members(attributes)
        const signatures = members(operations)
        if (signatures.some((operation) => !hasSignature(operation)))
          refuse(
            "classifiers",
            `give ${quote(name)} operation signatures with visibility, such as +find(id: AccountId): Account. ${alternative}`,
          )
        const methods = signatures.flatMap((operation) => operationLines(kit, operation, inner))
        if (fields.length + methods.length > limit)
          advise(
            "classifiers",
            "block-count",
            `${quote(name)} has ${String(fields.length + methods.length)} member lines, continuations included, and a classifier reads well with ${String(limit)}. Keep the members the finding needs.`,
          )
        const col = at % columns
        const row = Math.floor(at / columns)
        const keyword = kind === "interface"
        const heights = (words: readonly string[]) =>
          words.reduce((height, line) => height + kit.labelSize(line, "body2", inner).h, 0)
        const height =
          kit.labelSize(`**${name}**`, row === 0 && rows > 1 ? "heading" : "body", inner).h +
          (keyword ? kit.labelSize("«interface»", "caption", inner).h : 0) +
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
      advise(
        "classifiers",
        "block-form",
        `the diagram shows no operation signature with visibility, or no typed UML relationship. Add both. ${alternative}`,
      )
    const route = routeOf(
      path,
      (name) => nodes.has(name),
      refuse,
      "classifier",
      () => (links[0] === undefined ? [] : [links[0].from.trim(), links[0].to.trim()]),
    )
    const litPair = route.length === 2 ? [...route].sort().join("\n") : ""
    const edges = joined(typedLinks, nodes)
    const heights = Array.from({ length: rows }, (_, row) =>
      Math.max(
        kit.number("{sizing.classDiagram.minClassifierHeight}"),
        ...[...nodes.values()].filter((node) => node.row === row).map(({ height }) => Math.ceil(height)),
      ),
    )
    const top = (row: number) => heights.slice(0, row).reduce((sum, h) => sum + h + rankGap, 0)
    const pairs = new Set<string>()
    const marks = new Map<string, Child[]>()
    const connections = edges.flatMap(({ from, to, kind, name, label = "" }) => {
      const a = nodes.get(from)!
      const b = nodes.get(to)!
      const dx = b.col - a.col
      const dy = b.row - a.row
      if (Math.abs(dx) + Math.abs(dy) !== 1)
        refuse("links", `put ${quote(from)} and ${quote(to)} next to each other within a row or column`)
      const pair = [from, to].sort().join("\n")
      if (pairs.has(pair)) refuse("links", `show one relationship between ${quote(from)} and ${quote(to)}`)
      pairs.add(pair)
      const direction: Direction = dx > 0 ? "right" : dx < 0 ? "left" : dy > 0 ? "down" : "up"
      const end = `Classifier: ${b.key}`
      const marked = `End: ${name}`
      const emphasis: Emphasis = pair === litPair ? "emphasised" : "default"
      const drawings = marker(
        kit,
        marked,
        kind,
        direction,
        endPosition(kit, direction, width, heights[b.row]!),
        emphasis,
      )
      marks.set(to, [...(marks.get(to) ?? []), ...drawings])
      const words = label.trim()
      const level = dy === 0
      const lift = kit.number("{space.400}")
      const labelBox = level
        ? box(
            Math.min(a.col, b.col) * (width + bay) + width,
            top(a.row) + heights[a.row]! / 2 - lift - kit.labelSize(words, "body2").h / 2,
            bay,
            kit.labelSize(words, "body2").h,
          )
        : box(
            a.col * (width + bay) + width / 2 + kit.number("{space.300}"),
            top(Math.max(a.row, b.row)) - rankGap / 2 - kit.labelSize(words, "body2").h / 2,
            width / 2,
            kit.labelSize(words, "body2").h,
          )
      return [
        shaft(
          kit,
          `Relation: ${name}`,
          `Classifier: ${a.key}`,
          drawings.length === 0 ? end : marked,
          kind,
          direction,
          emphasis,
        ),
        ...(words === ""
          ? []
          : [
              kit.part(
                "label",
                {
                  name: `Relation label: ${name}`,
                  text: words,
                  size: emphasis === "emphasised" ? "subheading" : "caption",
                  emphasis: emphasis === "emphasised" ? "emphasised" : "muted",
                  align: level ? "center" : "left",
                },
                { absolute: true, box: labelBox, sizing: fixed },
              ),
            ]),
      ]
    })
    const cards = [...nodes.values()].map(({ name, key, row, col, keyword, fields, methods }) =>
      kit.part(
        "classifier",
        { name: `Classifier: ${key}` },
        {
          box: box(col * (width + bay), top(row), width, heights[row]!),
          sizing: fixed,
          layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
          children: [
            columnFrame(
              `Name: ${key}`,
              { sizing: fill, padding: { t: compartmentInset, r: inset, b: compartmentInset, l: inset } },
              [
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
                kit.part("label", { name: "Classifier name", text: name, size: nameSize(row) }),
              ],
            ),
            ...(fields.length === 0 ? [] : [compartment(kit, `Attributes: ${key}`, fields)]),
            ...(methods.length === 0 ? [] : [compartment(kit, `Operations: ${key}`, methods)]),
            ...(marks.get(name) ?? []),
          ],
        },
      ),
    )
    const graphWidth = columns * width + (columns - 1) * bay
    const graphHeight = heights.reduce((sum, h) => sum + h, (rows - 1) * rankGap)
    return columnFrame(
      "Class diagram",
      {
        box: {
          ...box(0, 0, 0, 0),
          w: graphWidth,
          h: minimumHeight(classifiers.length, columns),
        },
        sizing: { w: "fixed", h: "hug" },
        padding: flat,
        align: "top-left",
      },
      [
        columnFrame(
          "Class diagram content",
          { box: box(0, 0, graphWidth, 0), sizing: { w: "fixed", h: "hug" }, gap: "{space.300}", padding: flat },
          [
            kit.part("header", { name: "Heading", text: heading, size: "small" }),
            {
              type: "frame",
              name: "Classifiers",
              props: { box: box(0, 0, graphWidth, graphHeight), sizing: fixed },
              children: [...cards, ...connections],
            },
            ...(aliases.trim() === ""
              ? []
              : [
                  kit.part("label", { name: "Type aliases", text: aliases.trim(), size: "caption", emphasis: "muted" }),
                ]),
          ],
        ),
      ],
    )
  },
})

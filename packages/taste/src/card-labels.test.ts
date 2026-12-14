import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import type { Child } from "./tree/index.js"
import { blockDefinitions, resolvedTree } from "./catalog/index.js"
import { labelledWords } from "./families/labels/index.js"
import { rowsLayout } from "./families/rows/index.js"
import { stagePoster } from "./families/pipelines/index.js"
import { stageLayout } from "./families/pipelines/index.js"
import { zoneLayout, type ZonePart } from "./families/zones/index.js"
import type { ZoneLink } from "./families/zones/index.js"
import { block, blocks, style } from "./index.js"
import { iconProblems } from "./icon-problems.js"
import { kitFor } from "./parts/index.js"
import { problemRules } from "./problem-rules.js"
import { styles, type Style } from "./variables/index.js"
import { formats, variablesOf } from "./variables/index.js"

type Theme = Style["theme"]
const { size } = formats[0]!
const refuse = (field: string, note: string): never => {
  throw new Error(`${field}: ${note}`)
}

const part = (name: string, layer: string, type: string, technology: string, icon: string, zone = ""): ZonePart => ({
  name,
  layer,
  type,
  technology,
  does: "",
  icon,
  ...(zone === "" ? {} : { zone }),
})

const zoned = [
  part("Checkout ALB", "Load balancing", "Load balancer", "Amazon ALB", "aws/elb"),
  part("EC2 1a", "Web tier", "Web server", "Amazon EC2", "aws/ec2", "eu-west-1a"),
  part("EC2 1b", "Web tier", "Web server", "Amazon EC2", "aws/ec2", "eu-west-1b"),
]
const zoneLinks: readonly ZoneLink[] = [
  { from: "Checkout ALB", to: "EC2 1a", says: "If healthy", over: "HTTPS" },
  { from: "Checkout ALB", to: "EC2 1b", says: "If healthy", over: "HTTPS" },
]

const rowParts = [
  { ...part("Ranger app", "Trailwatch", "Web app", "Vue", "lucide/app-window"), does: "Logs closures" },
  { ...part("Closure service", "Trailwatch", "Service", "Go", "tech/go"), does: "Accepts closures" },
  { ...part("Ranger", "", "Person", "", ""), does: "Patrols park" },
  { ...part("Email relay", "", "Software System", "", "lucide/mail"), does: "Sends alerts" },
]
const rowLinks: readonly ZoneLink[] = [
  { from: "Ranger", to: "Ranger app", says: "Logs closures", over: "HTTPS" },
  { from: "Ranger app", to: "Closure service", says: "Posts closures", over: "HTTPS" },
  { from: "Closure service", to: "Email relay", says: "Sends alerts", over: "SMTP" },
]

const staged = [
  { ...part("orders_raw", "Bronze", "Dataset", "Amazon S3", "aws/s3"), does: "Raw orders" },
  { ...part("Order schema", "Checks", "Job", "Glue", "aws/glue"), does: "Enforces schema" },
  { ...part("orders_clean", "Silver", "Dataset", "Amazon S3", "aws/s3"), does: "Clean orders" },
]
const stageLinks: readonly ZoneLink[] = [
  { from: "orders_raw", to: "Order schema", says: "Raw orders", over: "S3" },
  { from: "Order schema", to: "orders_clean", says: "Clean orders", over: "S3" },
]

function words(node: Child): string[] {
  const props = (node as { props?: Record<string, unknown> }).props ?? {}
  const text = props.text as { chars?: string } | undefined
  const own = [typeof text?.chars === "string" ? text.chars : "", typeof props.label === "string" ? props.label : ""]
  const children = (node as { children?: readonly Child[] }).children ?? []
  return [...own, ...children.flatMap(words)].filter((each) => each !== "")
}

function drawn(child: Child, theme: Theme) {
  const tree = resolvedTree("card-labels-fixture", child as never, { theme, size })
  const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const measure = doom.measureWith({})
  const layers = doom.resolveSlide(fold, slides[0]!, measure)
  expect(doom.slideLayoutProblems(fold, slides[0]!, layers, measure, problemRules)).toEqual([])
  return [...fold.nodes.values()].flatMap((node) => {
    const text = doom.propOf(node, "text")
    return text === undefined ? [] : [text.chars]
  })
}

const layouts = {
  zone: (kit: ReturnType<typeof kitFor>) =>
    zoneLayout(
      {
        parts: zoned,
        zones: [
          { name: "eu-west-1a", icon: "" },
          { name: "eu-west-1b", icon: "" },
          { name: "Web tier", icon: "" },
        ],
        links: zoneLinks,
        limits: { most: 3, across: 2 },
        growth: 1.2,
        neighboursOnly: true,
        routing: "lanes",
        refuse,
      },
      kit,
    ).child,
  rows: (kit: ReturnType<typeof kitFor>) =>
    rowsLayout(
      {
        parts: rowParts,
        zones: [{ name: "Trailwatch", icon: "" }],
        links: rowLinks,
        limits: { across: 2 },
        gap: { column: 240, row: 96, people: 96, side: 80 },
        refuse,
      },
      kit,
    ).child,
  stage: (kit: ReturnType<typeof kitFor>) => stageLayout({ parts: staged, links: stageLinks, refuse }, kit).child,
}

describe("labelled architecture cards", () => {
  for (const style of styles.filter(({ id }) => id === "consulting" || id === "midnight"))
    for (const [name, layout] of Object.entries(layouts)) {
      const kit = kitFor(
        { name: "card-labels-fixture" },
        { theme: style.theme, variables: variablesOf(style.theme, size) },
      )

      it(`draws no brackets in ${name} card or link text in ${style.id}`, () => {
        const child = layout(kit)
        expect(words(child).filter((each) => /[[\]]/u.test(each))).toEqual([])
        expect(drawn(child, style.theme).filter((each) => /[[\]]/u.test(each))).toEqual([])
      })
    }
})

describe("labelled kind line", () => {
  const kind = { name: "Web", type: "Container", technology: "React", does: "", icon: "tech/react" }

  it("names the technology beside the kind when the part has a product icon", () => {
    expect(labelledWords(kind).context).toBe("CONTAINER, REACT")
    expect(
      labelledWords({ ...kind, name: "Checkout", type: "Web server", technology: "Amazon EC2", icon: "aws/ec2" })
        .context,
    ).toBe("WEB SERVER, AMAZON EC2")
  })

  it("does not repeat a product the name already says, or an empty technology", () => {
    expect(labelledWords({ ...kind, name: "React app" }).context).toBe("CONTAINER")
    expect(labelledWords({ ...kind, technology: "" }).context).toBe("CONTAINER")
  })
})

const posters = {
  zone: (kit: ReturnType<typeof kitFor>) =>
    zoneLayout(
      {
        parts: zoned.map(({ zone: _zone, ...each }) => ({ ...each, does: "Serves checkout" })),
        zones: [{ name: "Web tier", icon: "" }],
        links: zoneLinks,
        limits: { most: 3, across: 2 },
        growth: 1.2,
        form: "poster",
        refuse,
      },
      kit,
    ).child,
  stage: (kit: ReturnType<typeof kitFor>) => {
    const { system } = stagePoster(
      { parts: staged, links: stageLinks, room: { x: 0, y: 0, w: 1600, h: 800 }, split: refuse, refuse },
      kit,
    )
    return system
  },
}

describe("labelled architecture posters", () => {
  for (const style of styles.filter(({ id }) => id === "consulting" || id === "midnight"))
    for (const [name, poster] of Object.entries(posters)) {
      const kit = kitFor(
        { name: "card-labels-fixture" },
        { theme: style.theme, variables: variablesOf(style.theme, size) },
      )

      it(`labels the kind on ${name} poster cards with no brackets in ${style.id}`, () => {
        const drawnWords = words(poster(kit))
        expect(drawnWords.filter((each) => /[[\]]/u.test(each))).toEqual([])
        expect(drawnWords.some((each) => /^(WEB SERVER|DATASET)(, [^\n]+)?\n/u.test(each))).toBe(true)
      })
    }
})

describe("icons in a style that uses none", () => {
  const consulting = styles.find(({ id }) => id === "consulting")!.theme
  const box = (x: number) => ({ x, y: 0, w: 48, h: 48, rotation: 0, flipH: false, flipV: false })
  const block = (name: string, x: number) => ({
    type: "frame" as const,
    name,
    props: { box: box(x), origin: { block: name, props: {} } },
    children: [
      {
        type: "shape" as const,
        name: `${name} icon`,
        props: { box: box(0), geometry: { kind: "icon", name: "aws/ec2" } },
      },
    ],
  })

  it("names icons in a block outside the architecture diagrams, not in one inside them", () => {
    const { doom: fold, slides } = doom.doomFromTree({
      theme: consulting,
      size,
      slides: [{ children: [block("request-path", 0), block("bar", 100)] as never }],
    })
    const found = iconProblems(fold, slides)
    expect(found.map(({ node }) => doom.propOf(fold.nodes.get(node), "name"))).toEqual(["bar icon"])
  })
})

function named(node: Child, name: string): Child | undefined {
  if ((node as { name?: string }).name === name) return node
  const children = (node as { children?: readonly Child[] }).children ?? []
  return children.map((child) => named(child, name)).find((each) => each !== undefined)
}

const modeOf = (node: Child | undefined) =>
  ((node as { props?: { layout?: { mode?: string } } } | undefined)?.props?.layout ?? {}).mode

describe("labelled architecture cards without an icon", () => {
  const plain = (parts: readonly ZonePart[], name: string) =>
    parts.map((each) => (each.name === name ? { ...each, icon: "" } : each))
  const cases = {
    zone: (kit: ReturnType<typeof kitFor>) =>
      zoneLayout(
        {
          parts: plain(zoned, "Checkout ALB"),
          zones: [
            { name: "eu-west-1a", icon: "" },
            { name: "eu-west-1b", icon: "" },
            { name: "Web tier", icon: "" },
          ],
          links: zoneLinks,
          limits: { most: 3, across: 2 },
          growth: 1.2,
          neighboursOnly: true,
          routing: "lanes",
          refuse,
        },
        kit,
      ).child,
    stage: (kit: ReturnType<typeof kitFor>) =>
      stageLayout({ parts: plain(staged, "Order schema"), links: stageLinks, refuse }, kit).child,
  }
  const iconless = { zone: ["Checkout ALB", "EC2 1a"], stage: ["Order schema", "orders_raw"] } as const
  for (const style of styles.filter(({ id }) => id === "consulting" || id === "midnight"))
    for (const [name, layout] of Object.entries(cases)) {
      const kit = kitFor(
        { name: "card-labels-fixture" },
        { theme: style.theme, variables: variablesOf(style.theme, size) },
      )
      it(`labels an icon-less ${name} card without brackets and keeps icons beside names in ${style.id}`, () => {
        const child = layout(kit)
        expect(drawn(child, style.theme).filter((each) => /[[\]]/u.test(each))).toEqual([])
        const [bare, marked] = iconless[name as keyof typeof iconless]
        expect(named(child, bare)).toBeDefined()
        if (name === "stage") {
          expect(named(child, `${bare} icon`)).toBeUndefined()
          expect(named(child, `${marked} icon`)).toBeDefined()
          return
        }
        expect(modeOf(named(child, bare))).not.toBe("row")
        expect(modeOf(named(child, marked))).toBe("row")
      })
    }
})

describe("a labelled kind line that cannot fit on one line", () => {
  const tight = [
    {
      name: "Policies",
      layer: "Sources",
      type: "Corpus",
      technology: "Amazon S3",
      does: "Policy files",
      icon: "aws/s3",
    },
    {
      name: "Input check",
      layer: "Extraction",
      type: "Guardrail",
      technology: "Bedrock",
      does: "Screens input",
      icon: "aws/bedrock",
    },
    {
      name: "Retriever",
      layer: "Indexing",
      type: "Service",
      technology: "Lambda",
      does: "Builds prompt",
      icon: "aws/lambda",
    },
    {
      name: "Generator",
      layer: "Grounding",
      type: "Model",
      technology: "Claude",
      does: "Cites sources",
      icon: "aws/bedrock",
    },
    {
      name: "Final check",
      layer: "Answer",
      type: "Guardrail",
      technology: "Bedrock",
      does: "Screens output",
      icon: "aws/bedrock",
    },
  ]
  const chain: readonly ZoneLink[] = [
    { from: "Policies", to: "Input check", says: "Sends files", over: "S3" },
    { from: "Input check", to: "Retriever", says: "Forwards question", over: "Lambda" },
    { from: "Retriever", to: "Generator", says: "Sends the prompt", over: "prompt" },
    { from: "Generator", to: "Final check", says: "Passes the answer", over: "Bedrock" },
  ]

  const short: readonly ZoneLink[] = [
    { from: "Policies", to: "Input check", says: "Sends files", over: "S3" },
    { from: "Input check", to: "Retriever", says: "Sends text", over: "web" },
    { from: "Retriever", to: "Generator", says: "Sends prompt", over: "API" },
  ]

  function lineTexts(child: Child, theme: Theme) {
    const tree = resolvedTree("card-labels-fixture", child as never, { theme, size })
    const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
    const found: string[] = []
    const visit = (layer: doom.Resolved) => {
      const text = doom.propOf(fold.nodes.get(doom.readNodeId(layer.id)!), "text")
      if (text !== undefined && layer.text !== null)
        for (const { start, end } of layer.text.lines) found.push(text.chars.slice(start, end).trim())
      layer.children.forEach(visit)
    }
    doom.resolveSlide(fold, slides[0]!, doom.measureWith({})).forEach(visit)
    return found
  }

  const drawings = {
    poster: (kit: ReturnType<typeof kitFor>) =>
      stagePoster({ parts: tight, links: chain, room: { x: 0, y: 0, w: 1760, h: 800 }, split: refuse, refuse }, kit)
        .system,
    slide: (kit: ReturnType<typeof kitFor>) =>
      stageLayout({ parts: tight.slice(0, 4), links: short, width: 1500, refuse }, kit).child,
  }

  for (const style of styles)
    for (const [name, draw] of Object.entries(drawings))
      it(`never starts or ends a line with the separator on a ${name} in ${style.id}`, () => {
        const kit = kitFor(
          { name: "card-labels-fixture" },
          { theme: style.theme, variables: variablesOf(style.theme, size) },
        )
        const lines = lineTexts(draw(kit), style.theme)
        const kind = name === "slide" ? ["Guardrail", "Service"] : ["GUARDRAIL", "SERVICE"]
        expect(lines.some((line) => kind.some((each) => line.startsWith(each)))).toBe(true)
        expect(lines.filter((line) => /^,/u.test(line))).toEqual([])
      })

  it("breaks a kind and technology that do not fit without the separator, and keeps them on one line when they fit", () => {
    const style = styles.find(({ id }) => id === "consulting")!
    const kit = kitFor(
      { name: "card-labels-fixture" },
      { theme: style.theme, variables: variablesOf(style.theme, size) },
    )
    const part = tight[0]!
    expect(labelledWords(part, { kit, width: 120 }).context).toBe("CORPUS\nAMAZON S3")
    expect(labelledWords(part, { kit, width: 600 }).context).toBe("CORPUS, AMAZON S3")
    expect(labelledWords(part).context).toBe("CORPUS, AMAZON S3")
  })
})

describe("every goal 4 architecture block", () => {
  const keepsOwnBrackets = new Set(["architecture", "state-machine"])
  const names = blocks()
    .map(({ name }) => name)
    .filter((name) => blockDefinitions.get(name)!.family === "architecture-diagrams" && !keepsOwnBrackets.has(name))

  it("draws its sample without a bracketed tag", () => {
    const { theme } = style("consulting")!
    const bracketed = names.filter((name) => {
      const tree = block(name, {}, { theme, size }) as unknown as Child
      return words(tree).some((each) => /[[\]]/u.test(each))
    })
    expect(bracketed).toEqual([])
  })
})

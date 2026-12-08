import type { NodeType } from "@airdesign/doom"
import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseSync, Visitor, type Program, type PropertyKey } from "oxc-parser"
import ts from "typescript-api"
import { describe, expect, it } from "vitest"

import { checkLayout, drawBlock, partNamesOf, type LayoutFrame } from "./block-tree.js"
import { definitions as blocks } from "./blocks/block-list.js"
import { definePart, type Kit } from "./parts/define-part.js"
import { kitFor, parts } from "./parts/index.js"
import { emphasis, text } from "./block-props.js"
import { blockVariablesByNeed } from "./variables.js"

const sourcesIn = (folder: string) => {
  const dir = fileURLToPath(new URL(folder, import.meta.url))
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .map((file) => ({ file: `${folder}/${file}`, source: readFileSync(`${dir}/${file}`, "utf8") }))
}

const drawn = [...sourcesIn("blocks"), ...sourcesIn("families")]

const definitions: ReadonlySet<unknown> = new Set(parts)
const drawingCode = (value: unknown) => typeof value === "function" || definitions.has(value)

type Source = ReturnType<typeof sourcesIn>[number]

const layoutBuilders: ReadonlySet<string> = new Set([
  "checkLayout",
  "drawBlock",
  "columnFrame",
  "rowFrame",
  "gridFrame",
  "plotFrame",
  "noPadding",
  "originBox",
])

function parseSource({ file, source }: Source): Program {
  const { program, errors } = parseSync(file, source)
  if (errors.length > 0) throw new Error(`${file}: ${errors.map(({ message }) => message).join("\n")}`)
  return program
}

async function importedOffenders(
  program: Program,
  file: string,
  rejects: (target: string, name: string, value: unknown) => boolean,
) {
  const reached: string[] = []
  for (const node of program.body) {
    if (node.type !== "ImportDeclaration" || node.importKind === "type") continue
    const from = node.source.value
    if (!from.startsWith(".")) continue
    const target = join(dirname(file), from)
    if (target !== "block-tree.js" && !target.startsWith("parts/")) continue
    const specifiers = node.specifiers.filter(
      (specifier) => specifier.type !== "ImportSpecifier" || specifier.importKind !== "type",
    )
    if (specifiers.length === 0) continue
    const exports: Readonly<Record<string, unknown>> = await import(
      new URL(from.replace(/\.js$/, ".ts"), new URL(file, import.meta.url)).href
    )
    const names = new Set(
      specifiers.flatMap((specifier) => {
        if (specifier.type === "ImportNamespaceSpecifier") return Object.keys(exports)
        if (specifier.type === "ImportDefaultSpecifier") return ["default"]
        const name = specifier.imported
        return [name.type === "Identifier" ? name.name : name.value]
      }),
    )
    for (const name of names)
      if (rejects(target, name, exports[name])) reached.push(`${file} imports ${name} from ${from}`)
  }
  return reached
}

const layers: ReadonlySet<string> = new Set(["shape", "slide", "slideRow", "deck"] satisfies Exclude<
  NodeType,
  "frame"
>[])

function literalText(node: PropertyKey): string | undefined {
  if (node.type === "Literal" && typeof node.value === "string") return node.value
  if (node.type === "TemplateLiteral" && node.expressions.length === 0) return node.quasis[0]?.value.cooked ?? undefined
  if (
    node.type === "TSAsExpression" ||
    node.type === "TSSatisfiesExpression" ||
    node.type === "TSTypeAssertion" ||
    node.type === "TSNonNullExpression"
  )
    return literalText(node.expression)
  return undefined
}

async function blockDrawingOffenders({ file, source }: Source) {
  const program = parseSource({ file, source })
  const reached: string[] = []
  const local: { start: number; end: number }[] = []
  new Visitor({
    CallExpression({ callee, arguments: [node] }) {
      if (callee.type === "Identifier" && callee.name === "drawBlock" && node !== undefined) local.push(node)
    },
    ObjectExpression({ properties, start, end }) {
      if (local.some((drawn) => drawn.start <= start && drawn.end >= end)) return
      for (const property of properties) {
        if (property.type !== "Property") continue
        const { key, value, computed } = property
        if ((!computed && key.type === "Identifier" ? key.name : literalText(key)) !== "type") continue
        const layer = literalText(value)
        if (layer !== undefined && layers.has(layer)) reached.push(`${file} builds a ${layer}`)
      }
    },
  }).visit(program)
  return reached.concat(
    await importedOffenders(program, file, (target, name, value) => {
      if (target === "block-tree.js") return !layoutBuilders.has(name)
      if (
        local.length > 0 &&
        ((target === "parts/text-layer.js" && ["textLayer", "textBeside"].includes(name)) ||
          (target === "parts/beside.js" && name === "beside"))
      )
        return false
      return drawingCode(value)
    }),
  )
}

function settingsOwners(file: ts.SourceFile) {
  const owners = new Set<string>()
  function visit(node: ts.Node) {
    if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node))
      for (const [, owner] of node.text.matchAll(/\{part\.([\w-]+)\./g)) if (owner !== undefined) owners.add(owner)
    ts.forEachChild(node, visit)
  }
  visit(file)
  return [...owners]
}

function placedPart(node: ts.CallExpression) {
  const {
    expression,
    arguments: [name],
  } = node
  if (
    ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === "kit" &&
    expression.name.text === "part" &&
    name !== undefined &&
    ts.isStringLiteralLike(name)
  )
    return name.text
  return undefined
}

function blockSettingsOffenders(sources: readonly Source[]) {
  const files = new Map(
    sources.map(({ file, source }) => [
      resolve(file),
      ts.createSourceFile(resolve(file), source, ts.ScriptTarget.Latest, true),
    ]),
  )
  const readers = [...files.values()].flatMap((file) => {
    const missing = new Set(settingsOwners(file))
    const [folder, base] = file.fileName.split("/").slice(-2)
    const stem = base === "block.ts" ? folder : base?.replace(/\.ts$/, "")
    const block = blocks.find(({ name }) => name === stem)
    if (block !== undefined)
      for (const name of Object.keys(blockVariablesByNeed[block.need].base)) {
        const [group, owner] = name.split(".")
        if (group === "part" && owner !== undefined) missing.delete(owner)
      }
    if (missing.size === 0) return []
    function visit(node: ts.Node) {
      if (missing.size === 0) return
      const part = ts.isCallExpression(node) ? placedPart(node) : undefined
      if (part !== undefined) missing.delete(part)
      ts.forEachChild(node, visit)
    }
    visit(file)
    return missing.size === 0 ? [] : [{ file, missing }]
  })
  if (readers.length === 0) return []

  const options: ts.CompilerOptions = { noLib: true }
  const program = ts.createProgram(
    readers.map(({ file }) => file.fileName),
    options,
    {
      ...ts.createCompilerHost(options),
      getSourceFile: (name) => files.get(name),
      resolveModuleNames: (names, from) =>
        names.map((name) => {
          const path = resolve(dirname(from), name.replace(/\.js$/, ".ts"))
          return name.startsWith(".") && files.has(path) ? { resolvedFileName: path } : undefined
        }),
    },
  )
  const checker = program.getTypeChecker()
  return readers
    .flatMap(({ file, missing }) => {
      const visited = new Set<ts.Node>()
      function visit(node: ts.Node) {
        if (missing.size === 0 || visited.has(node)) return
        visited.add(node)
        if (ts.isCallExpression(node)) {
          const part = placedPart(node)
          if (part !== undefined) missing.delete(part)
          const symbol = checker.getSymbolAtLocation(node.expression)
          const helper = symbol && (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol)
          for (const declaration of helper?.declarations ?? [])
            if (files.has(resolve(declaration.getSourceFile().fileName))) visit(declaration)
        }
        ts.forEachChild(node, visit)
      }
      visit(file)
      return [...missing].map((owner) => `${relative(".", file.fileName)}: ${owner}`)
    })
    .sort()
}

function partSettingsOffenders(sources: readonly Source[]) {
  return sources
    .flatMap(({ file, source }) => {
      const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest)
      const owners = settingsOwners(parsed)
      if (owners.length === 0) return []
      const defined = new Set<string>()
      function visit(node: ts.Node) {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "definePart") {
          const [definition] = node.arguments
          if (definition !== undefined && ts.isObjectLiteralExpression(definition)) {
            for (const property of definition.properties)
              if (
                ts.isPropertyAssignment(property) &&
                ts.isIdentifier(property.name) &&
                property.name.text === "name" &&
                ts.isStringLiteralLike(property.initializer)
              )
                defined.add(property.initializer.text)
          }
        }
        ts.forEachChild(node, visit)
      }
      visit(parsed)
      return owners.filter((owner) => !defined.has(owner)).map((owner) => `${file}: ${owner}`)
    })
    .sort()
}

const nonValueGridlines: Readonly<Record<string, string>> = {
  "blocks/prove/box-plot/block.ts": "Median: ",
  "blocks/prove/diverging-bar/block.ts": "Total rule",
  "blocks/prove/forest-plot/block.ts": "Pooled separator",
  "blocks/plan/gantt/block.ts": "Gridline ",
  "blocks/prove/radar/block.ts": "Grid: ",
  "blocks/plan/roadmap/block.ts": "Gridline ",
}

function placedName(props: ts.Expression | undefined, file: ts.SourceFile): string {
  if (props === undefined || !ts.isObjectLiteralExpression(props)) return ""
  for (const property of props.properties) {
    if (!ts.isPropertyAssignment(property) || property.name.getText(file) !== "name") continue
    const value = property.initializer
    if (ts.isStringLiteralLike(value)) return value.text
    if (ts.isTemplateExpression(value)) return value.head.text
  }
  return ""
}

function axisOffenders({ file, source }: Source): string[] {
  if (file === "parts/value-axis.ts") return []
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest)
  const found: string[] = []
  let guide = nonValueGridlines[file]
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const {
        expression,
        arguments: [part, props],
      } = node
      if (
        ts.isPropertyAccessExpression(expression) &&
        expression.name.text === "part" &&
        part !== undefined &&
        ts.isStringLiteralLike(part)
      ) {
        const prefix = placedName(props, parsed)
        if (part.text === "gridline") {
          if (prefix === guide) guide = undefined
          else found.push("gridline")
        }
        if (
          part.text === "tick" ||
          (part.text === "label" && /\btick\b/i.test(prefix)) ||
          (part.text === "value-label" && file === "blocks/prove/forest-plot/block.ts" && prefix === "Ratio: ")
        )
          found.push("tick")
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(parsed)
  return found.map((offender) => `${file}: ${offender}`)
}

describe("layers come from parts or explicit block drawings", () => {
  it("keeps variable data imports out of blocks and parts", () => {
    const folder = fileURLToPath(new URL("../files/variables/", import.meta.url))
    const offenders = [...drawn, ...sourcesIn("parts")].flatMap(({ file, source }) => {
      const from = fileURLToPath(new URL(file, import.meta.url))
      return ts
        .preProcessFile(source, true)
        .importedFiles.flatMap(({ fileName }) =>
          relative(folder, resolve(dirname(from), fileName)).startsWith("..") ? [] : [file],
        )
    })
    expect(offenders.sort()).toEqual([])
  })

  it.each(drawn.filter(({ file }) => file !== "blocks/index.ts"))(
    "keeps drawing inside its boundary in $file",
    async ({ file, source }) => {
      expect(await blockDrawingOffenders({ file, source })).toEqual([])
    },
  )

  it.each([
    ["a single-quoted shape", "const shape = { type: 'shape' }", "builds a shape"],
    ["a quoted layer key", "const slide = { ['type']: 'slide' }", "builds a slide"],
    [
      "an aliased drawing import",
      'import { textLayer as copy } from "../parts/text-layer.js"',
      "imports textLayer from ../parts/text-layer.js",
    ],
    [
      "a namespace drawing import",
      "import * as layer from '../parts/text-layer.js'",
      "imports textLayer from ../parts/text-layer.js",
    ],
  ])("rejects %s in a block", async (_case, source, reason) => {
    const file = "blocks/sample.ts"
    expect(await blockDrawingOffenders({ file, source })).toContain(`${file} ${reason}`)
  })

  it("assembles numeric ticks and gridlines through value-axis", () => {
    expect([...drawn, ...sourcesIn("parts")].flatMap(axisOffenders).toSorted()).toEqual([])
  })

  it("rejects standalone gridlines and ticks on a positioning map", () => {
    const file = "blocks/compare/positioning-map/block.ts"
    const source = 'kit.part("gridline", { name: "Range guide" }); kit.part("tick")'
    expect(axisOffenders({ file, source })).toEqual([`${file}: gridline`, `${file}: tick`])
  })

  it("only reads settings for parts the block places", () => {
    expect(blockSettingsOffenders(drawn)).toEqual([])
  }, 15_000)

  it("reports a legend setting read when the block draws its own legend", () => {
    const file = "blocks/sample.ts"
    const setting = 'const gap = "{part.legend.gap}"'
    expect(blockSettingsOffenders([{ file, source: setting }])).toEqual([`${file}: legend`])
    expect(blockSettingsOffenders([{ file, source: String.raw`const gap = "\u007bpart.legend.gap}"` }])).toEqual([
      `${file}: legend`,
    ])
    expect(blockSettingsOffenders([{ file, source: 'kit.part("legend", {})' }])).toEqual([])
    expect(blockSettingsOffenders([{ file, source: `${setting}; kit.part("legend", {})` }])).toEqual([])
  })

  it("only credits placements in the shared block helpers it calls", () => {
    const file = "blocks/sample.ts"
    const setting = 'const gap = "{part.legend.gap}"'
    const chart = {
      file: "blocks/chart.ts",
      source: `import { key } from "./table.js"
        export const placeLegend = (kit) => key(kit)
        export const chartHeader = (kit) => kit.part("header", {})`,
    }
    const table = { file: "blocks/table.ts", source: 'export const key = (kit) => kit.part("legend", {})' }
    const importHelpers = 'import { placeLegend as legend, chartHeader } from "./chart.js"'
    expect(
      blockSettingsOffenders([{ file, source: `${importHelpers}; ${setting}; legend(kit)` }, chart, table]),
    ).toEqual([])
    expect(
      blockSettingsOffenders([{ file, source: `${importHelpers}; ${setting}; chartHeader(kit)` }, chart, table]),
    ).toEqual([`${file}: legend`])
  })

  it("only reads its own settings in a part source", () => {
    expect(partSettingsOffenders(sourcesIn("parts"))).toEqual([])
    expect(
      partSettingsOffenders([
        {
          file: "parts/sample.ts",
          source: `definePart({
        name: "sample",
        settings: { own: "{part.sample.gap}", foreign: "{part.legend.gap}" },
        build: (props, settings, kit) => kit.part("legend", {}),
      })`,
        },
      ]),
    ).toEqual(["parts/sample.ts: legend"])
  })

  it("never builds one part from another part's definition", async () => {
    const reached: string[] = []
    for (const source of sourcesIn("parts").filter(({ file }) => file !== "parts/index.ts" && file !== "parts/list.ts"))
      reached.push(
        ...(await importedOffenders(
          parseSource(source),
          source.file,
          (target, _name, value) => target.startsWith("parts/") && definitions.has(value),
        )),
      )
    expect(reached).toEqual([])
  })

  const compound = (frame: (kit: Kit) => LayoutFrame) =>
    definePart({
      name: "pair",
      group: "text",
      tier: "compound",
      props: { name: text("Pair"), emphasis },
      variants: [],
      settings: {},
      build: (_props, _settings, kit) => frame(kit),
    })
  const column = { mode: "column", gap: "{space.100}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" } as const

  it("keeps a placed part when a block draws its geometry and still checks its fill", () => {
    const kit = kitFor({ name: "sample" })
    const chevron = kit.part("chevron", { name: "Step" })
    const withGeometry = {
      ...chevron,
      props: { ...chevron.props, geometry: { kind: "preset", name: "chevron" } },
    } as const
    expect(() => checkLayout(withGeometry)).toThrow("Step: draw geometry with a part")
    const drawn = drawBlock(withGeometry)
    expect(() => checkLayout(drawn)).not.toThrow()
    expect(partNamesOf(drawn)).toEqual(["chevron"])
    expect(() => checkLayout(drawBlock({ ...drawn, props: { ...drawn.props, fills: [] } }))).toThrow(
      "Step: draw fills with a part",
    )
  })

  it("builds a compound part from simple parts in a layout frame, and refuses one that draws a layer itself", () => {
    const kit = kitFor({ name: "pair", tier: "compound" })
    const held = compound((parts) => ({
      type: "frame",
      name: "Pair",
      props: { layout: column },
      children: [parts.part("label", { text: "Revenue" }), parts.part("caption", { text: "FY26" })],
    }))
    expect(held.build({}, kit)).toMatchObject({ name: "Pair", children: [{ name: "Label" }, { name: "Caption" }] })
    const strokes = [{ kind: "solid", color: { var: "text" } }]
    const drawn = compound(() => ({
      type: "frame",
      name: "Pair",
      props: { layout: column, strokes } as never,
      children: [],
    }))
    expect(() => drawn.build({}, kit)).toThrow("Pair: draw strokes with a part")
  })
})

describe("legend samples", () => {
  const kit = kitFor({ name: "sample" })

  it("rejects radar's block-authored fill on a direct legend label", () => {
    const {
      labels: [label],
    } = kit.legendNames(
      [{ part: "line", words: "North" }],
      [[{ place: { plot: { x: 0.5, y: 0.5 } }, w: 320, h: 120 }]],
      "diagram",
    )
    const painted = {
      ...label!,
      props: { ...label!.props, fills: [{ kind: "solid", color: { var: "background" } }] },
    } as const
    expect(() => checkLayout(painted)).toThrow("Series: North: draw fills with a part")
  })

  it("pairs a flat swatch or a reused mark with each label", () => {
    const entries = [
      { part: "swatch", words: "North", props: { color: "accent2" } },
      { part: "point", words: "South", props: { fill: "ring" } },
    ]
    const legend = kit.part("legend", { entries })
    expect(legend.props?.layout).toMatchObject({ mode: "row", wrap: true })
    const [north, south] = legend.children ?? []
    expect(north?.children).toMatchObject([
      { name: "Key: North swatch", props: { fills: [{ color: { var: "accent2" } }] } },
      { name: "Key: North", props: { text: { chars: "North" } } },
    ])
    expect(south?.children).toMatchObject([
      { name: "Key: South swatch", props: { geometry: { kind: "ellipse" }, fills: [] } },
      { name: "Key: South", props: { text: { chars: "South" } } },
    ])
    expect(kit.part("legend", { entries, flow: "column" }).props?.layout).toMatchObject({ mode: "column" })
  })

  it("requires a legend to place a swatch", () => {
    expect(() => kit.part("swatch")).toThrow("place swatch through legend")
  })
})

import { readdirSync, readFileSync } from "node:fs"
import { dirname, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript-api"
import { describe, expect, it } from "vitest"

import type { LayoutFrame } from "./block-tree.js"
import { definePart, type Kit } from "./parts/define-part.js"
import { kitFor, parts } from "./parts/index.js"
import { emphasis, text } from "./block-props.js"

const sourcesIn = (folder: string) => {
  const dir = fileURLToPath(new URL(folder, import.meta.url))
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .map((file) => ({ file: `${folder}/${file}`, source: readFileSync(`${dir}/${file}`, "utf8") }))
}

const importedValues = (source: string) =>
  [...source.matchAll(/^import (?!type )\{([^}]*)\} from "([^"]+)"/gm)].flatMap(([, names, from]) =>
    names!
      .split(",")
      .map((each) => each.trim())
      .filter((each) => each !== "" && !each.startsWith("type "))
      .map((name) => ({ name, from: from! })),
  )

const valueIn = async (file: string, from: string, name: string) => {
  const module: Readonly<Record<string, unknown>> = await import(
    new URL(from.replace(/\.js$/, ".ts"), new URL(file, import.meta.url)).href
  )
  return module[name]
}

const definitions: ReadonlySet<unknown> = new Set(parts)
const drawingCode = (value: unknown) => typeof value === "function" || definitions.has(value)

type Source = ReturnType<typeof sourcesIn>[number]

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

const legacyAxisHelpers = new Map([
  ["./chart.js", new Set(["valueTicks", "valueLabels", "acrossLabels"])],
  ["./group-plot.js", new Set(["groupPlot"])],
  ["./interval-plot.js", new Set(["intervalPlot"])],
  ["./two-measures.js", new Set(["measuresPlot"])],
])

const nonValueGridlines: Readonly<Record<string, string>> = {
  "blocks/box-plot.ts": "Median: ",
  "blocks/diverging-bar.ts": "Total rule",
  "blocks/forest-plot.ts": "Pooled separator",
  "blocks/gantt.ts": "Gridline ",
  "blocks/positioning-map.ts": "Range guide: ",
  "blocks/roadmap.ts": "Gridline ",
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
  const helpers = new Map<string, string>()
  const found: string[] = []
  let guide = nonValueGridlines[file]
  for (const node of parsed.statements) {
    if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) continue
    const names = node.importClause?.namedBindings
    const legacy = legacyAxisHelpers.get(node.moduleSpecifier.text)
    if (legacy === undefined || names === undefined || !ts.isNamedImports(names)) continue
    for (const { propertyName, name } of names.elements) {
      const original = (propertyName ?? name).text
      if (legacy.has(original)) helpers.set(name.text, original)
    }
  }
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const {
        expression,
        arguments: [part, props],
      } = node
      if (ts.isIdentifier(expression)) {
        const helper = helpers.get(expression.text)
        if (helper !== undefined) found.push(helper)
      }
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
          (part.text === "value-label" && file === "blocks/forest-plot.ts" && prefix === "Ratio: ")
        )
          found.push("tick")
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(parsed)
  return found.map((offender) => `${file}: ${offender}`)
}

const valueAxisDebt = [
  "blocks/area.ts: valueTicks",
  "blocks/box-plot.ts: groupPlot",
  "blocks/bubble.ts: measuresPlot",
  "blocks/candlestick.ts: valueTicks",
  "blocks/chart.ts: gridline",
  "blocks/chart.ts: tick",
  "blocks/chart.ts: tick",
  "blocks/control-chart.ts: valueTicks",
  "blocks/error-bar-chart.ts: groupPlot",
  "blocks/fan-chart.ts: valueTicks",
  "blocks/forest-plot.ts: tick",
  "blocks/gap-analysis.ts: acrossLabels",
  "blocks/group-plot.ts: gridline",
  "blocks/group-plot.ts: valueLabels",
  "blocks/interval-plot.ts: tick",
  "blocks/line.ts: valueTicks",
  "blocks/mekko.ts: tick",
  "blocks/mekko.ts: valueLabels",
  "blocks/pareto.ts: gridline",
  "blocks/pareto.ts: tick",
  "blocks/pareto.ts: tick",
  "blocks/positioning-map.ts: measuresPlot",
  "blocks/range-chart.ts: intervalPlot",
  "blocks/scatter.ts: measuresPlot",
  "blocks/small-multiples.ts: gridline",
  "blocks/small-multiples.ts: tick",
  "blocks/survival-curve.ts: gridline",
  "blocks/survival-curve.ts: valueLabels",
  "blocks/tornado.ts: intervalPlot",
  "blocks/two-measures.ts: acrossLabels",
  "blocks/two-measures.ts: valueLabels",
]

const partSettingsDebt = [
  "blocks/dot-plot.ts: legend",
  "blocks/icon-grid.ts: icon-with-text",
  "blocks/persona.ts: avatar",
  "blocks/target-against-actual.ts: legend",
]

describe("only parts draw layers", () => {
  it("keeps variable data imports out of blocks and parts", () => {
    const folder = fileURLToPath(new URL("../files/variables/", import.meta.url))
    const offenders = [...sourcesIn("blocks"), ...sourcesIn("parts")].flatMap(({ file, source }) => {
      const from = fileURLToPath(new URL(file, import.meta.url))
      return ts
        .preProcessFile(source, true)
        .importedFiles.flatMap(({ fileName }) =>
          relative(folder, resolve(dirname(from), fileName)).startsWith("..") ? [] : [file],
        )
    })
    expect(offenders.sort()).toEqual([])
  })

  it.each(sourcesIn("blocks").filter(({ file }) => file !== "blocks/index.ts"))(
    "keeps drawing code out of $file",
    async ({ file, source }) => {
      const reached: string[] = []
      if (/type: "shape"/.test(source)) reached.push(`${file} builds a shape`)
      for (const { name, from } of importedValues(source)) {
        const parted = from.startsWith("../parts/") && drawingCode(await valueIn(file, from, name))
        const marked = from === "../block-tree.js" && name !== "checkLayout"
        if (parted || marked) reached.push(`${file} imports ${name} from ${from}`)
      }
      expect(reached).toEqual([])
    },
  )

  it("assembles numeric ticks and gridlines through value-axis, up to the listed debt", () => {
    expect([...sourcesIn("blocks"), ...sourcesIn("parts")].flatMap(axisOffenders).toSorted()).toEqual(valueAxisDebt)
  })

  it("rejects separate scale layers and allows the existing positioning guide", () => {
    const guide = 'kit.part("gridline", { name: `Range guide: ${y}` }, { plot: { y } })'
    const file = "blocks/positioning-map.ts"
    expect(axisOffenders({ file, source: guide })).toEqual([])
    expect(axisOffenders({ file, source: `${guide}; ${guide}; kit.part("tick")` })).toEqual([
      `${file}: gridline`,
      `${file}: tick`,
    ])
    expect(axisOffenders({ file: "blocks/new.ts", source: guide })).toEqual(["blocks/new.ts: gridline"])
  })

  it("only reads settings for parts the block places, up to the listed debt", () => {
    expect(blockSettingsOffenders(sourcesIn("blocks"))).toEqual(partSettingsDebt)
  })

  it("reports a legend setting read when the block draws its own legend", () => {
    const file = "blocks/sample.ts"
    const setting = 'const gap = "{part.legend.gap}"'
    expect(blockSettingsOffenders([{ file, source: setting }])).toEqual([`${file}: legend`])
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
    for (const { file, source } of sourcesIn("parts").filter(({ file }) => file !== "parts/index.ts"))
      for (const { name, from } of importedValues(source))
        if (from.startsWith("./") && definitions.has(await valueIn(file, from, name)))
          reached.push(`${file} imports ${name} from ${from}`)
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

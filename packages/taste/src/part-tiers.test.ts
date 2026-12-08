import { readdirSync, readFileSync } from "node:fs"
import ts from "typescript-api"
import { expect, it } from "vitest"
import { partNamesOf, type TemplateNode } from "./tree/index.js"
import { isPart } from "./tree/testing.js"
import { kitFor, parts } from "./parts/index.js"
import { progressTracker } from "./blocks/plan/progress-tracker/block.js"
import { emphasis } from "./tree/index.js"
import { definePart } from "./parts/testing.js"

const kit = kitFor({ name: "sample" })

const registered = new Set(parts.map(({ name }) => name))

function unregisteredMarkers(node: TemplateNode): readonly string[] {
  const names = partNamesOf(node)
  return [
    ...(isPart(node) && (names.length === 0 || names.some((name) => !registered.has(name))) ? [node.name] : []),
    ...(node.children ?? []).flatMap(unregisteredMarkers),
  ]
}

it("registers every part marker in compound drawings", () => {
  expect(
    [
      kit.part("axis"),
      kit.part("axis", { direction: "up" }),
      kit.part("code-snippet", { highlight: 1, note: "Check stock", noteLine: 1 }),
      kit.part("quote"),
      kit.part("range-bar"),
      kit.part("range-bar", { candle: "rising" }),
      progressTracker.build({}, kitFor(progressTracker)).frame,
    ].flatMap(unregisteredMarkers),
  ).toEqual([])
})

it("rejects a part placement by a simple part", () => {
  const sample = definePart({
    name: "sample",
    group: "mark",
    tier: "simple",
    props: { emphasis },
    settings: {},
    variants: [],
    build: (_props, _settings, _children, layers) => {
      expect(Object.keys(layers)).toEqual(["number"])
      return { type: "shape", name: "Sample" }
    },
  })
  expect(() => kitFor(sample).part("label")).toThrow("a simple part draws only layers")
  expect(sample.build({}, kit)).toMatchObject({ name: "Sample" })
})

it("keeps kit construction in the part registry", () => {
  const folder = new URL("./parts/", import.meta.url)
  const offenders = readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter(
      (file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && file !== "index.ts" && file !== "kit-for.ts",
    )
    .filter((file) => {
      const source = readFileSync(new URL(file, folder), "utf8")
      const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest)
      return parsed.statements.some(
        (node) =>
          ts.isImportDeclaration(node) &&
          node.importClause?.isTypeOnly !== true &&
          ts.isStringLiteral(node.moduleSpecifier) &&
          ["./kit.js", "./index.js", "../kit.js", "../index.js"].includes(node.moduleSpecifier.text),
      )
    })
  expect(offenders).toEqual([])
})

it("draws gridlines, reference lines and step lines with one rectangle builder", () => {
  const roles = ["gridline", "reference-line", "step-line"]
  const copied = roles.filter((role) => {
    const source = readFileSync(new URL(`./parts/${role}/part.ts`, import.meta.url), "utf8")
    const file = ts.createSourceFile(role, source, ts.ScriptTarget.Latest)
    function drawsRectangle(node: ts.Node): boolean {
      return (
        (ts.isPropertyAssignment(node) &&
          (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) &&
          node.name.text === "kind" &&
          ts.isStringLiteral(node.initializer) &&
          node.initializer.text === "rect") ||
        ts.forEachChild(node, (child) => drawsRectangle(child) || undefined) === true
      )
    }
    return drawsRectangle(file)
  })
  expect(copied).toEqual([])
  expect(roles.map((role) => kit.part(role).props)).toMatchObject([
    { geometry: { kind: "rect" }, box: { h: "{part.gridline.weight}" }, opacity: "{part.gridline.faded}" },
    {
      geometry: { kind: "rect" },
      box: { h: "{part.reference-line.weight}" },
      opacity: "{part.reference-line.faded.default}",
    },
    { geometry: { kind: "rect" }, box: { h: "{part.step-line.weight}" }, opacity: "{part.step-line.faded}" },
  ])
})

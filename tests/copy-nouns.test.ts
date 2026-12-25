import { readFileSync } from "node:fs"
import path from "node:path"
import { parseSync } from "oxc-parser"
import { expect, it } from "vitest"
import { products } from "../packages/doom/src/model/limits.js"
import { worktreeFiles } from "../tooling/shared/git-files.mjs"

const root = path.resolve(import.meta.dirname, "..")
const sources = worktreeFiles(root, ["apps/web/src/*.ts", "apps/web/src/*.tsx"]).filter(
  (file) => !/\.test\.tsx?$/.test(file),
)
const read = (file: string) => readFileSync(path.join(root, file), "utf8")
const inFolder = (file: string, folder: string) => file.startsWith(`apps/web/src/${folder}/`)

const shownWithNoFileOpen = ["account", "admin", "connect", "credits", "decks", "samples", "settings", "templates"]
const runWithAFileOpen = ["apps/web/src/decks/deck-template.ts", "apps/web/src/account/feedback-dialog.tsx"]

const onlyADeckShows = [
  "presentCopy",
  "showtimeCopy",
  "slideSkipCopy",
  "skippedSlides",
  "exportCopy.allSkipped",
  "exportCopy.rangeSkipped",
]

const meansTheBrowserPage = ["pageLoadCopy.failed", "productCopy.newerVersionPage"]

type Node = { readonly type: string } & Readonly<Record<string, unknown>>
type Line = {
  readonly file: string
  readonly name: string
  readonly words: string
  readonly product: string | null
  readonly helper: boolean
}

const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && "type" in value
const wordsOf = (node: Node): string | undefined => {
  if (node.type === "Literal" && typeof node["value"] === "string") return node["value"]
  return node.type === "TemplateElement" ? (node["value"] as { cooked: string }).cooked : undefined
}
const isText = (value: unknown) => isNode(value) && wordsOf(value) !== undefined
const calleeOf = (node: Node): string => {
  const callee = node["callee"] as { readonly name?: string; readonly object?: Node; readonly property?: Node }
  return callee.name ?? `${String(callee.object?.["name"])}.${String(callee.property?.["name"])}`
}
const keyOf = (node: Node): string => {
  const key = node["key"] as { readonly name?: string; readonly value?: string }
  return key.name ?? key.value ?? ""
}
const typed = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression"])
const skipped = (node: Node) =>
  (node.type.startsWith("TS") && !typed.has(node.type)) ||
  node.type === "ImportDeclaration" ||
  (node.type === "BinaryExpression" && /==/.test(String(node["operator"])))

function linesOf(file: string, source: string): readonly Line[] {
  const found: Line[] = []
  let helper = false
  const walk = (value: unknown, names: readonly string[], product: string | null): void => {
    if (Array.isArray(value)) return value.forEach((each) => walk(each, names, product))
    if (!isNode(value) || skipped(value)) return
    if (value.type === "ObjectExpression") {
      const members = value["properties"] as readonly Node[]
      const keys = members.map((each) => (each.type === "Property" ? keyOf(each) : ""))
      if (names.length === 1 && keys.length > 1 && keys.every((key) => products.some((product) => product === key)))
        return members.forEach((each) => walk(each["value"], names, keyOf(each)))
    }
    if (value.type === "Property") return walk(value["value"], [...names, keyOf(value)], product)
    const id = value["id"]
    const named =
      (value.type === "VariableDeclarator" || value.type === "FunctionDeclaration") && names.length === 0 && isNode(id)
        ? [String(id["name"])]
        : names
    const call = value.type === "CallExpression" ? (value["callee"] as { readonly name?: string }).name : undefined
    const inside = call === "forEachProduct" ? "every" : product
    const words = wordsOf(value)
    if (words !== undefined) found.push({ file, name: named.slice(0, 2).join("."), words, product: inside, helper })
    for (const [key, child] of Object.entries(value)) if (key !== "id") walk(child, named, inside)
  }
  for (const statement of parseSync(file, source).program.body) {
    helper = statement.type !== "ExportNamedDeclaration"
    walk(statement, [], null)
  }
  return found
}

const deckNoun = /\b(?:deck|slide)s?\b/i
const pageNoun = /(?<!off-|reload the )\bpages?\b/i
const nounIn = (words: string) => deckNoun.test(words) || pageNoun.test(words)

const spoken =
  /^(?:aria-(?:label|description|roledescription|valuetext)|title|placeholder|alt|label|description|text|body|action)$/
const productRead = /\b\w*(?:Copy|Words|Starters)\s*(?:\?\.|\.|\[\s*["'`])\s*(?:deck|page|motion)\b/g

function spelledOutIn(file: string, source: string): readonly string[] {
  const found = [...source.matchAll(productRead)].map(
    ([read]) => `${file} reads ${read} whichever product is open. Read it by the open file's product`,
  )
  const say = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(say)
    if (!isNode(value) || skipped(value) || /^JSX(?:Element|Fragment)$/.test(value.type)) return
    if (value.type === "Property" && keyOf(value) === "id") return
    const words = value.type === "JSXText" ? String(value["value"]).trim() : wordsOf(value)
    if (words !== undefined && nounIn(words))
      found.push(`${file} spells out ${JSON.stringify(words)}. Say it with forEachProduct in the copy folder`)
    const code = value.type === "CallExpression" ? (value["arguments"] as readonly Node[]) : []
    for (const child of Object.values(value).flat()) if (!code.includes(child as Node) || !isText(child)) say(child)
  }
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!isNode(value)) return
    if (value.type === "JSXElement" || value.type === "JSXFragment") say(value["children"])
    if (value.type === "JSXAttribute" && spoken.test(String((value["name"] as Node)["name"]))) say(value["value"])
    if (value.type === "CallExpression" && /^(?:toast\.(?!dismiss)\w+|tellRefusal)$/.test(calleeOf(value)))
      say(value["arguments"])
    Object.values(value).forEach(walk)
  }
  walk(parseSync(file, source).program.body)
  return found
}

function faultsIn(copy: readonly Line[], readers: Readonly<Record<string, string>>): readonly string[] {
  return copy.flatMap(({ file, name, words, product, helper }) => {
    const said = `${file} ${name}: ${JSON.stringify(words)}`
    if (product === "deck") return pageNoun.test(words) ? [`${said} says page in a deck`] : []
    if (product === "page") return deckNoun.test(words) ? [`${said} says deck or slide in a page file`] : []
    if (product === "motion") return nounIn(words) ? [`${said} says deck, slide or page in a film`] : []
    if (product === "every")
      return nounIn(words) ? [`${said} spells out a noun. Take it from the words forEachProduct gives`] : []
    if (!nounIn(words) || onlyADeckShows.some((each) => name === each || name.startsWith(`${each}.`))) return []
    if (helper) return [`${said} is in a helper, where no check sees who reads it. Say it in an exported line`]
    if (!deckNoun.test(words) && meansTheBrowserPage.includes(name)) return []
    const [table, key] = name.split(".")
    const read = new RegExp(
      key === undefined
        ? `\\b${name}\\b`
        : `\\b${table}\\s*(?:\\??\\.\\s*${key}\\b|(?:\\?\\.)?\\[\\s*(?:["'\`]${key}["'\`]|[^"'\`\\s]))|\\{[^{}]*\\b${key}\\b[^{}]*\\}\\s*=\\s*${table}\\b`,
    )
    return Object.entries(readers)
      .filter(([, source]) => read.test(source))
      .map(([reader]) => `${said} is read in an open file by ${reader}. Say it with forEachProduct`)
  })
}

const copy = sources.filter((file) => inFolder(file, "copy"))
const insideAFile = sources.filter(
  (file) =>
    runWithAFileOpen.includes(file) ||
    (!inFolder(file, "copy") && !shownWithNoFileOpen.some((folder) => inFolder(file, folder))),
)

it("lets no line in an open file name the other product", () => {
  const lines = copy.flatMap((file) => linesOf(file, read(file)))
  expect(lines.length).toBeGreaterThan(500)
  expect(faultsIn(lines, Object.fromEntries(insideAFile.map((file) => [file, read(file)])))).toEqual([])
})

it("lets no screen that runs with a file open spell out a noun or pick a product itself", () => {
  expect(runWithAFileOpen.filter((file) => !sources.includes(file))).toEqual([])
  expect(insideAFile.flatMap((file) => spelledOutIn(file, read(file)))).toEqual([])
})

it("catches a line that names a product in every place one can be written", () => {
  const faults = (source: string, readers = {}) => faultsIn(linesOf("a-copy.ts", source), readers)
  expect(faults("export const a = forEachProduct(({ unit }) => ({ add: `Add ${unit}`, drop: `Drop slide` }))")).toEqual(
    ['a-copy.ts a.drop: "Drop slide" spells out a noun. Take it from the words forEachProduct gives'],
  )
  expect(faults('export const a = { deck: { one: "A page" }, page: { one: "A slide" } }')).toEqual([
    'a-copy.ts a.one: "A page" says page in a deck',
    'a-copy.ts a.one: "A slide" says deck or slide in a page file',
  ])
  expect(faults('export const a = { deck: { one: "A deck" }, motion: { one: "A slide" } }')).toEqual([
    'a-copy.ts a.one: "A slide" says deck, slide or page in a film',
  ])
  const plain = "export const a = { add: (n: number) => `Slide ${n}` }"
  expect(faults(plain, { "home.tsx": "a.other" })).toEqual([])
  expect(faults(plain, { "editor.tsx": "<p>{a.add(1)}</p>" })).toEqual([
    'a-copy.ts a.add: "Slide " is read in an open file by editor.tsx. Say it with forEachProduct',
  ])
  for (const reader of ["const { add } = a", "a\n  .add(1)", 'a["add"](1)', "a[key](1)"])
    expect(faults(plain, { "editor.tsx": reader })).toHaveLength(1)
  expect(faults('export const a = { add: "Add page" }', { "editor.tsx": "a.add" })).toHaveLength(1)
  expect(faults('const add = "Add slide"\nexport const a = { add }')).toEqual([
    'a-copy.ts add: "Add slide" is in a helper, where no check sees who reads it. Say it in an exported line',
  ])
})

it("catches a noun or a product written outside the copy folder", () => {
  const spelled = (source: string) => spelledOutIn("editor.tsx", source)
  for (const source of [
    "<p>Add a slide</p>",
    '<p>{many ? "Slides" : count}</p>',
    '<Button title="Deck" />',
    "<Button aria-label={`Page ${n}`} />",
    'toast.refusal("Unable to copy the deck link.")',
    'tellRefusal("This page is full")',
    "slideListCopy.deck.slideLimit(9)",
    'airaStarters["page"].empty',
  ])
    expect(spelled(source), source).toHaveLength(1)
  for (const source of [
    '<p className="deck-view">{sections("slide").map(row)}</p>',
    "toast.refusal(words, { id: `deck-demoted-${n}` })",
    "slideListCopy[product].slideLimit(9)",
  ])
    expect(spelled(source), source).toEqual([])
})

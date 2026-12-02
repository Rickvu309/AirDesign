import { spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parseSync } from "oxc-parser"

await import("../apps/api/src/source-hooks.ts")
const { bindingProblem } = await import("../packages/taste/src/pieces.ts")

const todoFile = "scripts/typed-values.todo.json"
const kitDir = "packages/taste/files/kit"
const definitionDirs = ["packages/taste/src/parts", "packages/taste/src/blocks"]
const guideFiles = (root) => [
  ...markdownUnder(root, "packages/agent/src").filter((file) => file.endsWith("/SKILL.md")),
  ...markdownUnder(root, "packages/taste/files").filter(
    (file) => file.endsWith("/SKILL.md") || file.startsWith("packages/taste/files/styles/"),
  ),
]
const hexColor = /^#[0-9a-f]{3,8}$/i
const alias = /^\{([^{}]+)\}$/
const arithmetic = new Set([0, 1, 2])
const tasteDir = "packages/taste/src"
const factsFile = `${tasteDir}/fixed-facts.ts`
const propertyArguments = new Map([
  [
    "block-props.js",
    {
      aspect: { data: [0] },
      counts: { data: [0] },
      fraction: { data: [0] },
      goals: { data: [0], bounds: 1 },
      items: { bounds: 2 },
      level: { data: [0, 1] },
      list: { data: [1, 2] },
      names: { bounds: 1 },
      portion: { data: [0] },
      records: { bounds: 2 },
      reference: { data: [0] },
      row: { data: [0] },
      rows: { data: [0] },
      series: { data: [0], bounds: 1 },
      spots: { data: [0, 1] },
      stages: { data: [0], bounds: 1 },
      whole: { data: [0, 1] },
    },
  ],
  ["measure-property.js", { measures: { data: [0] } }],
  ["number-property.js", { number: { data: [0] } }],
  ["plotted-property.js", { plotted: { data: [0], bounds: 1 }, sized: { data: [0], bounds: 1 } }],
  ["target-rows-property.js", { targetRows: { data: [0] } }],
])
const prosePixels = /(?<![\w.])(?:([xywh]):\s*(\d+)|(\d+) px|y (\d{3,4})|(\d+) apart|radius (\d+))\b/g

function filesUnder(root, dir, extension) {
  const full = path.join(root, dir)
  if (!existsSync(full)) return []
  return readdirSync(full, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)))
    .toSorted()
}

export function kitValues(piece, where) {
  const found = []
  const typed = (holder, key, field) => {
    const value = holder?.[key]
    if ((typeof value === "number" && value !== 0) || (typeof value === "string" && hexColor.test(value)))
      found.push({ source: "kit", where, field, value })
  }
  const misused = (value, field) => {
    if (Array.isArray(value)) for (const each of value) misused(each, field)
    else if (typeof value === "object" && value !== null)
      for (const [key, each] of Object.entries(value)) misused(each, [...field, key])
    else {
      const name = typeof value === "string" ? alias.exec(value)?.[1] : undefined
      const problem = name === undefined ? undefined : bindingProblem(name, field)
      if (problem !== undefined) found.push({ source: "kit", where, field: field.join("."), value: problem })
    }
  }
  const walk = (node, inFlow) => {
    const props = node.props ?? {}
    misused(props, [])
    typed(props.layout, "gap", "layout.gap")
    for (const side of Object.keys(props.layout?.padding ?? {})) typed(props.layout.padding, side, "layout.padding")
    for (const side of Object.keys(props.text?.padding ?? {})) typed(props.text.padding, side, "text.padding")
    for (const para of props.text?.paras ?? []) typed(para, "spaceAfter", "para.spaceAfter")
    for (const span of props.text?.spans ?? []) {
      typed(span, "size", "span.size")
      typed(span, "color", "span.color")
    }
    typed(props, "radius", "radius")
    typed(props, "opacity", "opacity")
    for (const paint of [...(props.fills ?? []), ...(props.strokes ?? [])]) {
      typed(paint, "opacity", "paint.opacity")
      typed(paint, "color", "paint.color")
    }
    typed(props.stroke, "weight", "stroke.weight")
    for (const side of Object.keys(props.stroke?.sides ?? {})) typed(props.stroke.sides, side, "stroke.side")
    if (props.box !== undefined) {
      if (node === piece || props.sizing?.w === "fixed") typed(props.box, "w", "box.w")
      if (node === piece || props.sizing?.h === "fixed") typed(props.box, "h", "box.h")
      if (!inFlow) {
        typed(props.box, "x", "box.x")
        typed(props.box, "y", "box.y")
      }
    }
    const flows = props.layout?.mode !== undefined && props.layout.mode !== "none"
    for (const child of node.children ?? []) walk(child, flows)
  }
  walk(piece, false)
  return found
}

const markdownUnder = (root, dir) => filesUnder(root, dir, ".md")

const nodesOf = (node, visit) => {
  if (Array.isArray(node)) for (const each of node) nodesOf(each, visit)
  else if (node !== null && typeof node === "object") {
    if (typeof node.type === "string") visit(node)
    for (const [key, value] of Object.entries(node)) if (key !== "parent") nodesOf(value, visit)
  }
}

function literalData(node, exempt) {
  if (node?.type === "Literal") exempt.add(node)
  else if (node?.type === "UnaryExpression" && ["-", "+"].includes(node.operator) && node.argument.type === "Literal")
    exempt.add(node.argument)
  else if (node?.type === "ArrayExpression") for (const element of node.elements) literalData(element, exempt)
  else if (node?.type === "ObjectExpression")
    for (const property of node.properties) {
      if (property.type === "Property" && !property.computed) literalData(property.value, exempt)
    }
}

function exemptNumbers(program, where) {
  const constructors = new Map()
  if (where === factsFile) constructors.set("facts", { name: "facts", data: [0] })
  for (const node of program.body) {
    if (node.type !== "ImportDeclaration" || !node.source.value.startsWith(".")) continue
    const source = path.posix.join(path.posix.dirname(where), node.source.value)
    if (path.posix.dirname(source) !== tasteDir) continue
    const properties = propertyArguments.get(path.posix.basename(source))
    for (const specifier of node.specifiers) {
      if (specifier.type !== "ImportSpecifier") continue
      const name = specifier.imported.name
      if (properties && Object.hasOwn(properties, name))
        constructors.set(specifier.local.name, { name, ...properties[name] })
    }
  }
  const exempt = new Set()
  nodesOf(program, (node) => {
    if (node.type !== "CallExpression" || node.callee.type !== "Identifier") return
    const constructor = constructors.get(node.callee.name)
    if (constructor === undefined) return
    const bounds = node.arguments[constructor.bounds]
    if (bounds?.type === "ObjectExpression")
      for (const property of bounds.properties) {
        if (property.type !== "Property" || property.computed) continue
        const key = property.key.name ?? property.key.value
        if (key === "min" || key === "max") literalData(property.value, exempt)
      }
    for (const position of constructor.data ?? []) {
      const argument = node.arguments[position]
      if (
        constructor.name === "aspect" &&
        argument?.type === "BinaryExpression" &&
        argument.operator === "/" &&
        argument.left.type === "Literal" &&
        argument.right.type === "Literal"
      ) {
        literalData(argument.left, exempt)
        literalData(argument.right, exempt)
      } else literalData(argument, exempt)
    }
  })
  return exempt
}

function definitionValues(script, where) {
  const { program, errors } = parseSync(where, script)
  if (errors.length > 0) return [{ source: "definition", where, field: "parse", value: errors[0].message }]
  const found = []
  const exempt = exemptNumbers(program, where)
  nodesOf(program, (node) => {
    if (node.type !== "Literal" || typeof node.value !== "number" || arithmetic.has(node.value)) return
    if (exempt.has(node)) return
    const line = script.slice(0, node.start).split("\n").length
    found.push({ source: "definition", where: `${where}:${line}`, field: node.raw, value: node.value })
  })
  return found
}

export function guideValues(markdown, where) {
  const found = []
  markdown.split("\n").forEach((line, index) => {
    for (const match of line.matchAll(prosePixels)) {
      const value = Number(match[2] ?? match[3] ?? match[4] ?? match[5] ?? match[6])
      if (value !== 0) found.push({ source: "guide", where: `${where}:${index + 1}`, field: match[0], value })
    }
  })
  return found
}

export const doomForms = [
  {
    file: "packages/doom/src/intent-place.ts",
    form: /\b(?:gap|pad|margin)Share\b/,
    field: "a share of the slide width for a gap, pad or margin",
  },
  {
    file: "packages/doom/src/intent-place.ts",
    form: /padFor\([^)]*\)\s*\/\s*2/,
    field: "the card corner as half the pad",
  },
  {
    file: "packages/doom/src/slide-placeholders.ts",
    form: /\b(?:gap|margin)Share\b/,
    field: "a share of the slide width for a gap or margin",
  },
  {
    file: "packages/doom/src/intent-add.ts",
    form: /Math\.max\(\s*\d[^\n]*iconStrokeDivisor/,
    field: "a typed floor for the icon stroke",
  },
  { file: "packages/doom/src/resolve-paint.ts", form: /Opacity\s*=\s*0?\.\d/, field: "a typed shadow opacity" },
  { file: "packages/doom/src/painted-face.ts", form: /Weight\s*=\s*\d{3}\b/, field: "a typed painted weight" },
]

export function doomValues(root) {
  return doomForms.flatMap(({ file, form, field }) => {
    const full = path.join(root, file)
    if (!existsSync(full)) return []
    return readFileSync(full, "utf8")
      .split("\n")
      .flatMap((line, index) =>
        form.test(line) ? [{ source: "doom", where: `${file}:${index + 1}`, field, value: line.trim() }] : [],
      )
  })
}

const read = (root, file) => readFileSync(path.join(root, file), "utf8")

export function typedValues(root) {
  const kit = existsSync(path.join(root, kitDir))
    ? readdirSync(path.join(root, kitDir))
        .filter((file) => file.endsWith(".json"))
        .toSorted()
        .flatMap((file) => kitValues(JSON.parse(read(root, `${kitDir}/${file}`)), `${kitDir}/${file}`))
    : []
  const guides = guideFiles(root)
    .filter((file) => existsSync(path.join(root, file)))
    .flatMap((file) => guideValues(read(root, file), file))
  const definitions = definitionDirs.flatMap((dir) =>
    filesUnder(root, dir, ".ts").flatMap((file) => definitionValues(read(root, file), file)),
  )
  const facts = existsSync(path.join(root, factsFile)) ? definitionValues(read(root, factsFile), factsFile) : []
  return [...kit, ...guides, ...definitions, ...facts, ...doomValues(root)]
}

export function findingsByFile(found) {
  const files = new Map()
  for (const each of found) {
    const file = each.where.replace(/:\d+$/, "")
    if (!files.has(file)) files.set(file, [])
    files.get(file).push(each)
  }
  return files
}

export function todoProblems(files, todo, mainTodo) {
  const problems = []
  for (const file of new Set([...files.keys(), ...Object.keys(todo)])) {
    const allowed = Object.hasOwn(todo, file) ? todo[file] : 0
    const actual = files.get(file)?.length ?? 0
    if (actual > allowed) problems.push({ file, message: `${actual} typed values, ${allowed} allowed`, show: true })
    if (actual < allowed) problems.push({ file, message: `reduce the todo from ${allowed} to ${actual}` })
    const prior = mainTodo?.[file] ?? 0
    if (mainTodo !== undefined && allowed > prior)
      problems.push({ file, message: `the todo may not grow from ${prior} to ${allowed}` })
  }
  return problems
}

function readTodo(source) {
  const todo = JSON.parse(source)
  if (
    todo === null ||
    typeof todo !== "object" ||
    Array.isArray(todo) ||
    Object.values(todo).some((count) => !Number.isSafeInteger(count) || count < 1)
  )
    throw new Error(`${todoFile} must map file paths to positive whole counts`)
  return todo
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
  const found = typedValues(root)
  const files = findingsByFile(found)
  const todo = readTodo(read(root, todoFile))
  const main = spawnSync("git", ["show", `origin/main:${todoFile}`], { cwd: root, encoding: "utf8" })
  const problems = todoProblems(files, todo, main.status === 0 ? readTodo(main.stdout) : undefined)
  for (const { file, message, show } of problems) {
    console.error(`${file}: ${message}`)
    if (show)
      for (const each of files.get(file))
        console.error(`${each.source} ${each.where} ${each.field} ${JSON.stringify(each.value)}`)
  }
  const count = (source) => found.filter((each) => each.source === source).length
  const total = Object.values(todo).reduce((sum, count) => sum + count, 0)
  console.log(
    `typed values: ${found.length} (kit ${count("kit")}, guide ${count("guide")}, definition ${count("definition")}, doom ${count("doom")}), todo ${total}`,
  )
  if (problems.length > 0) {
    console.log("Read design values by name and remove resolved values from the todo.")
    process.exitCode = 1
  }
}

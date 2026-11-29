import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parseSync } from "oxc-parser"

await import("../apps/api/src/source-hooks.ts")
const { bindingProblem } = await import("../packages/taste/src/pieces.ts")

const kitDir = "packages/taste/files/kit"
const definitionDirs = ["packages/taste/src/parts", "packages/taste/src/blocks"]
const recipeDirs = ["packages/taste/files/charts", "packages/taste/files/diagrams"]
const guideFiles = (root) => [
  "packages/agent/src/execute/SKILL.md",
  ...markdownUnder(root, "packages/taste/files").filter(
    (file) => file.endsWith("/SKILL.md") || file.startsWith("packages/taste/files/styles/"),
  ),
]
const hexColor = /^#[0-9a-f]{3,8}$/i
const alias = /^\{([^{}]+)\}$/
const arithmetic = new Set([0, 1, 2])
const digitCounts = new Set(["toFixed", "toPrecision"])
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
      const problem = name === undefined || name.startsWith("parameters.") ? undefined : bindingProblem(name, field)
      if (problem !== undefined) found.push({ source: "kit", where, field: field.join("."), value: problem })
    }
  }
  const walk = (node, depth, inFlow) => {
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
    if (depth > 0 && props.box !== undefined) {
      if (props.sizing?.w === "fixed") typed(props.box, "w", "box.w")
      if (props.sizing?.h === "fixed") typed(props.box, "h", "box.h")
      if (!inFlow) {
        typed(props.box, "x", "box.x")
        typed(props.box, "y", "box.y")
      }
    }
    const flows = props.layout?.mode !== undefined && props.layout.mode !== "none"
    for (const child of node.children ?? []) walk(child, depth + 1, flows)
  }
  walk(piece, 0, false)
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

export function recipeValues(script, where) {
  const { program, errors } = parseSync("recipe.js", script)
  if (errors.length > 0) return [{ source: "recipe", where, field: "parse", value: errors[0].message }]
  let readFrom
  const blocks = []
  const counts = new Set()
  nodesOf(program, (node) => {
    if (
      node.type === "CallExpression" &&
      node.callee.type === "MemberExpression" &&
      digitCounts.has(node.callee.property?.name)
    )
      for (const argument of node.arguments) counts.add(argument.start)
    if (
      node.type === "BinaryExpression" &&
      node.operator === "**" &&
      node.left.type === "Literal" &&
      node.left.value === 10
    )
      counts.add(node.left.start)
    if (node.type === "CallExpression" && node.callee.type === "Identifier" && node.callee.name === "variables")
      readFrom = Math.min(readFrom ?? node.start, node.start)
    if (node.type === "VariableDeclarator" && node.id.type === "Identifier" && node.id.name === "block" && node.init)
      blocks.push([node.init.start, node.init.end])
  })
  const found = []
  const lineOf = (at) => script.slice(0, at).split("\n").length
  nodesOf(program, (node) => {
    if (node.type !== "Literal" || typeof node.value !== "number") return
    if (node.start < (readFrom ?? 0) || arithmetic.has(node.value) || counts.has(node.start)) return
    if (blocks.some(([start, end]) => node.start >= start && node.end <= end)) return
    found.push({ source: "recipe", where: `${where}:${lineOf(node.start)}`, field: node.raw, value: node.value })
  })
  return found
}

function propertyArguments(program) {
  const constructors = new Set()
  nodesOf(program, (node) => {
    if (node.type === "ImportDeclaration" && node.source.value.endsWith("/block-props.js"))
      for (const specifier of node.specifiers) constructors.add(specifier.local.name)
  })
  const spans = []
  nodesOf(program, (node) => {
    if (node.type === "CallExpression" && node.callee.type === "Identifier" && constructors.has(node.callee.name))
      spans.push([node.start, node.end])
  })
  return spans
}

function definitionValues(script, where) {
  const { program, errors } = parseSync(where, script)
  if (errors.length > 0) return [{ source: "definition", where, field: "parse", value: errors[0].message }]
  const found = []
  const properties = propertyArguments(program)
  nodesOf(program, (node) => {
    if (node.type !== "Literal" || typeof node.value !== "number" || arithmetic.has(node.value)) return
    if (properties.some(([start, end]) => node.start >= start && node.end <= end)) return
    const line = script.slice(0, node.start).split("\n").length
    found.push({ source: "definition", where: `${where}:${line}`, field: node.raw, value: node.value })
  })
  return found
}

const fenced = /```js\n([\s\S]*?)```/g

export function guideValues(markdown, where, { skipCode = false } = {}) {
  const found = []
  let inCode = false
  markdown.split("\n").forEach((line, index) => {
    if (line.startsWith("```")) inCode = !inCode
    if (inCode && skipCode) return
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
        .flatMap((file) => {
          const { parameters: _parameters, ...piece } = JSON.parse(read(root, `${kitDir}/${file}`))
          return kitValues(piece, `${kitDir}/${file}`)
        })
    : []
  const recipeFiles = recipeDirs.flatMap((dir) => markdownUnder(root, dir))
  const recipes = recipeFiles.flatMap((file) =>
    [...read(root, file).matchAll(fenced)].flatMap(([, script]) => recipeValues(script, file)),
  )
  const guides = guideFiles(root)
    .filter((file) => existsSync(path.join(root, file)))
    .flatMap((file) => guideValues(read(root, file), file, { skipCode: recipeFiles.includes(file) }))
  const definitions = definitionDirs.flatMap((dir) =>
    filesUnder(root, dir, ".ts").flatMap((file) => definitionValues(read(root, file), file)),
  )
  return [...kit, ...recipes, ...guides, ...definitions, ...doomValues(root)]
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
  const found = typedValues(root)
  for (const each of found) console.log(`${each.source} ${each.where} ${each.field} ${JSON.stringify(each.value)}`)
  const count = (source) => found.filter((each) => each.source === source).length
  console.log(
    `typed values: ${String(found.length)} (kit ${String(count("kit"))}, recipe ${String(count("recipe"))}, guide ${String(count("guide"))}, definition ${String(count("definition"))}, doom ${String(count("doom"))})`,
  )
  if (found.length > 0) {
    console.log(
      "Read the value from variables({}) by a name whose category may set that field, or keep block geometry in `const block = {...}` or a piece's parameters for existing recipes and kit pieces.",
    )
    process.exitCode = 1
  }
}

import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { parseSync, visitorKeys } from "oxc-parser"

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

const paint = /^(?:colou?r|fills?|strokes?|ink|outline|background|foreground|paint|shadow)$/i
const geometry =
  /^(?:x|y|w|h|[xy][12]|(?:min|max)?(?:width|height|[wh])|gap|(?:row|column)Gap|padding(?:Top|Right|Bottom|Left)?|inset|radius|cornerRadius|strokeWidth|weight|fontSize|size|opacity|rotation|spaceAfter|lineHeight|diameter|dx|dy|margin|thickness|offset|top|left|right|bottom)$/i
const normalized = new Set(["x", "y", "x1", "x2", "y1", "y2", "offset"])
const svgNumber = /[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?/gi
const numericPath = (value) =>
  /^\s*[mlhvcsqtaz][\d.\s,+eEmlhvcsqtaz-]+$/i.test(value) &&
  [...value.matchAll(svgNumber)].some(([number]) => ![0, 0.5, 1].includes(Number(number)))
const hex = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i
const operators = {
  "+": (left, right) => left + right,
  "-": (left, right) => left - right,
  "*": (left, right) => left * right,
  "/": (left, right) => left / right,
  "%": (left, right) => left % right,
  "**": (left, right) => left ** right,
  "<<": (left, right) => left << right,
  ">>": (left, right) => left >> right,
  ">>>": (left, right) => left >>> right,
  "|": (left, right) => left | right,
  "&": (left, right) => left & right,
  "^": (left, right) => left ^ right,
}
const checkedNodes = new Set(["CallExpression", "Property", "BinaryExpression", "Literal"])
const wrappers = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
  "TSNonNullExpression",
  "ChainExpression",
])
const functionScopes = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"])
const blockScopes = new Set([
  "BlockStatement",
  "CatchClause",
  "ForStatement",
  "ForInStatement",
  "ForOfStatement",
  "SwitchStatement",
])
const isNode = (node) => typeof node?.type === "string"
const nameOf = (node) => node?.name ?? node?.value
const keyOf = (node) => (node.computed ? (node.key?.value ?? node.property?.value) : nameOf(node.key ?? node.property))

function bind(scope, pattern, binding, keys = []) {
  switch (pattern.type) {
    case "Identifier":
      scope.names.set(pattern.name, { ...binding, keys })
      break
    case "AssignmentPattern":
      bind(scope, pattern.left, binding, keys)
      break
    case "RestElement":
      bind(scope, pattern.argument, {})
      break
    case "ObjectPattern":
      for (const property of pattern.properties) {
        if (property.type === "RestElement") bind(scope, property, {})
        else bind(scope, property.value, binding, [...keys, keyOf(property)])
      }
      break
    case "ArrayPattern":
      pattern.elements.forEach((element, index) => {
        if (element !== null) bind(scope, element, binding, [...keys, index])
      })
      break
  }
}

function walkProgram(program, visit) {
  const top = { names: new Map() }
  const walk = (node, parent, scope) => {
    if (node.type.startsWith("TS") && !wrappers.has(node.type)) return
    const childScope =
      functionScopes.has(node.type) || blockScopes.has(node.type) ? { parent: scope, names: new Map() } : scope
    if (node.type === "VariableDeclaration")
      for (const { id, init } of node.declarations) bind(scope, id, node.kind === "const" ? { node: init } : {})
    if (functionScopes.has(node.type)) {
      if (node.id) bind(node.type === "FunctionDeclaration" ? scope : childScope, node.id, {})
      for (const param of node.params) bind(childScope, param, {})
    }
    if (node.type === "CatchClause" && node.param) bind(childScope, node.param, {})
    visit(node, parent, childScope)
    for (const key of visitorKeys[node.type] ?? []) {
      const child = node[key]
      if (Array.isArray(child)) {
        for (const each of child) if (isNode(each)) walk(each, node, childScope)
      } else if (isNode(child)) walk(child, node, childScope)
    }
  }
  walk(program, undefined, top)
  return top
}

function importPath(where, source) {
  if (!source?.startsWith(".")) return undefined
  return path.posix.join(path.posix.dirname(where), source)
}

function sourceFiles(root) {
  const files = new Map()
  const locations = new WeakMap()

  function load(where) {
    if (files.has(where)) return files.get(where)
    const full = path.join(root, where)
    if (!existsSync(full)) {
      files.set(where, undefined)
      return undefined
    }
    const script = readFileSync(full, "utf8")
    const { program, errors } = parseSync(where, script, { preserveParens: false })
    const file = { where, script, errors, nodes: [], exports: new Map(), stars: [] }
    files.set(where, file)
    if (errors.length > 0) return file
    file.scope = walkProgram(program, (node, parent, scope) => {
      locations.set(node, { file, parent, scope })
      if (checkedNodes.has(node.type)) file.nodes.push(node)
    })
    for (const item of program.body) {
      const from = importPath(where, item.source?.value)
      if (item.type === "ImportDeclaration" && item.importKind !== "type")
        for (const specifier of item.specifiers) {
          const name = specifier.type === "ImportNamespaceSpecifier" ? "*" : (nameOf(specifier.imported) ?? "default")
          bind(file.scope, specifier.local, { from, name })
        }
      if (item.type === "ExportDefaultDeclaration") file.exports.set("default", { node: item.declaration })
      if (item.type === "ExportAllDeclaration" && from) file.stars.push(from)
      if (item.type !== "ExportNamedDeclaration" || item.exportKind === "type") continue
      if (item.declaration?.type === "VariableDeclaration") {
        const names = { names: new Map() }
        for (const { id } of item.declaration.declarations) bind(names, id, {})
        for (const name of names.names.keys()) file.exports.set(name, { local: name })
      }
      for (const specifier of item.specifiers) {
        const name = nameOf(specifier.local)
        file.exports.set(nameOf(specifier.exported), from ? { from, name } : { local: name })
      }
    }
    return file
  }

  const resolve = (from) => {
    if (from.startsWith("../") || from.endsWith(".json")) return undefined
    if (from.endsWith(".js")) return load(from.slice(0, -3) + ".ts") ?? load(from)
    if (path.extname(from) === "") return load(from + ".ts") ?? load(from + "/index.ts")
    return load(from)
  }
  return { load, resolve, locations }
}

function uses(root) {
  const { load, resolve, locations } = sourceFiles(root)
  const allowances = new WeakMap()
  const seen = new Set()

  const bindingOf = (scope, name) => {
    for (let each = scope; each !== undefined; each = each.parent) {
      if (each.names.has(name)) return each.names.get(name)
    }
  }

  const constructorOf = (node) => {
    if (node.callee.type !== "Identifier") return undefined
    const { scope, file } = locations.get(node)
    const { name, from } = bindingOf(scope, node.callee.name) ?? {}
    if (file.where === factsFile && node.callee.name === "facts") return { data: [0], kind: "fact" }
    if (!from || path.posix.dirname(from) !== tasteDir) return undefined
    const property = propertyArguments.get(path.posix.basename(from).replace(/\.ts$/, ".js"))?.[name]
    if (property) return { ...property, kind: name === "counts" ? "count" : "data" }
  }

  function fromExport(from, name, keys) {
    const file = resolve(from)
    if (!file) return []
    const key = `${file.where}:${name}`
    if (seen.has(key)) return []
    seen.add(key)
    try {
      const entry = file.exports.get(name)
      if (entry?.local) return fromBinding(bindingOf(file.scope, entry.local), keys)
      if (entry) return fromBinding(entry, keys)
      return file.stars.flatMap((star) => fromExport(star, name, keys))
    } finally {
      seen.delete(key)
    }
  }

  function fromBinding(binding, keys) {
    if (binding?.from)
      return binding.name === "*"
        ? fromExport(binding.from, keys[0], keys.slice(1))
        : fromExport(binding.from, binding.name, keys)
    return binding?.node ? leaves(binding.node, [...(binding.keys ?? []), ...keys]) : []
  }

  function leaves(node, keys = []) {
    if (!node || seen.has(node)) return []
    seen.add(node)
    try {
      return descend(node, keys)
    } finally {
      seen.delete(node)
    }
  }

  function descend(node, keys) {
    if (wrappers.has(node.type)) return leaves(node.expression, keys)
    switch (node.type) {
      case "Identifier":
        return fromBinding(bindingOf(locations.get(node).scope, node.name), keys)
      case "MemberExpression":
        return leaves(node.object, [node.computed ? resolvedConstant(node.property) : keyOf(node), ...keys])
      case "CallExpression": {
        const constructor = constructorOf(node)
        if (constructor?.kind !== "fact" && constructor?.kind !== "count") return []
        const values = leaves(node.arguments[0], keys)
        for (const value of values) allow(value, constructor.kind)
        return values
      }
      case "ConditionalExpression":
        return [...leaves(node.consequent, keys), ...leaves(node.alternate, keys)]
      case "LogicalExpression":
        return [...leaves(node.left, keys), ...leaves(node.right, keys)]
      case "ObjectExpression":
        return objectLeaves(node.properties, keys)
      case "ArrayExpression":
        return keys.length === 0
          ? node.elements.flatMap((element) => leaves(element))
          : node.elements.flatMap((element, index) =>
              keys[0] === undefined || Number(keys[0]) === index ? leaves(element, keys.slice(1)) : [],
            )
      case "SpreadElement":
        return leaves(node.argument, keys)
      default:
        return keys.length === 0 ? [node] : []
    }
  }

  function objectLeaves(properties, keys) {
    if (keys.length === 0) return properties.flatMap((node) => leaves(node.type === "Property" ? node.value : node))
    const [key, ...rest] = keys
    const values = []
    for (const node of properties.toReversed()) {
      if (node.type === "SpreadElement") values.push(...leaves(node.argument, keys))
      else if (key === undefined || key === keyOf(node)) {
        values.push(...leaves(node.value, rest))
        if (key !== undefined) break
      }
    }
    return values
  }

  function allow(node, kind) {
    if (!node || allowances.has(node)) return
    allowances.set(node, kind)
    if (node.type === "UnaryExpression") allow(node.argument, kind)
    if (node.type === "BinaryExpression") {
      allow(node.left, kind)
      allow(node.right, kind)
    }
    if (node.type === "TemplateLiteral") for (const each of node.expressions) allow(each, kind)
  }

  function collectAllowances(file) {
    for (const node of file.nodes) {
      if (node.type === "Property" && keyOf(node) === "default") {
        const { parent } = locations.get(node)
        if (parent.properties?.some((property) => keyOf(property) === "accepts"))
          for (const value of leaves(node.value)) allow(value, "data")
      }
      if (node.type !== "CallExpression") continue
      const constructor = constructorOf(node)
      if (!constructor) continue
      for (const position of constructor.data ?? [])
        for (const value of leaves(node.arguments[position])) allow(value, constructor.kind)
      const bounds = node.arguments[constructor.bounds]
      if (bounds?.type === "ObjectExpression")
        for (const property of bounds.properties)
          if (property.type === "Property" && ["min", "max"].includes(keyOf(property)))
            for (const value of leaves(property.value)) allow(value, "data")
    }
  }

  function constant(node) {
    if (node.type === "Literal") return node.value
    if (node.type === "UnaryExpression" && ["+", "-", "~"].includes(node.operator)) {
      const value = resolvedConstant(node.argument)
      if (typeof value === "number") return node.operator === "-" ? -value : node.operator === "~" ? ~value : value
    }
    if (node.type === "BinaryExpression" && Object.hasOwn(operators, node.operator)) {
      const left = resolvedConstant(node.left)
      const right = resolvedConstant(node.right)
      if (typeof left === "number" && typeof right === "number") return operators[node.operator](left, right)
      if (node.operator === "+" && typeof left === "string" && typeof right === "string") return left + right
    }
    if (node.type === "TemplateLiteral") {
      const values = node.expressions.map(resolvedConstant)
      if (values.every((value) => typeof value === "string" || typeof value === "number"))
        return node.quasis.map(({ value }, index) => value.cooked + (values[index] ?? "")).join("")
    }
  }

  const evaluating = new Set()
  function resolvedConstant(node) {
    const values = leaves(node)
    if (values.length !== 1 || evaluating.has(values[0])) return undefined
    evaluating.add(values[0])
    try {
      return constant(values[0])
    } finally {
      evaluating.delete(values[0])
    }
  }

  return { load, locations, collectAllowances, allowances, leaves, constant, resolvedConstant }
}

const fieldOf = (key) => {
  if (key === "d" || key === "path" || key === "pathData") return "path"
  if (paint.test(key)) return "paint"
  if (geometry.test(key)) return "geometry"
}

function readsDimension(node) {
  if (node.type === "Identifier")
    return geometry.test(node.name) || /(?:Width|Height|Radius|Gap|Inset)$/.test(node.name)
  if (node.type === "MemberExpression") return geometry.test(keyOf(node))
  if (node.type === "CallExpression") return node.arguments.some(readsDimension)
  return false
}

export function definitionValues(root, paths) {
  const { load, locations, collectAllowances, allowances, leaves, constant, resolvedConstant } = uses(root)
  const files = [...paths, factsFile].map(load).filter(Boolean)
  for (const file of files) collectAllowances(file)
  const found = []
  const reported = new Set()

  function record(node, field, value) {
    if (reported.has(node)) return
    reported.add(node)
    const { file } = locations.get(node)
    const line = file.script.slice(0, node.start).split("\n").length
    found.push({ source: "definition", where: `${file.where}:${line}`, field, value })
  }

  function countsOf(node, visited = new Set()) {
    return leaves(node).flatMap((value) => {
      if (allowances.get(value) === "count") return [value]
      if (visited.has(value)) return []
      visited.add(value)
      if (value.type === "BinaryExpression" && Object.hasOwn(operators, value.operator))
        return [...countsOf(value.left, visited), ...countsOf(value.right, visited)]
      if (value.type === "UnaryExpression") return countsOf(value.argument, visited)
      return []
    })
  }

  function repeatsFrom(node, count) {
    for (let parent = locations.get(node).parent; parent; parent = locations.get(parent).parent) {
      if (parent.type !== "CallExpression") continue
      if (
        parent.callee.type !== "MemberExpression" ||
        parent.callee.object.name !== "Array" ||
        keyOf(parent.callee) !== "from"
      )
        continue
      const length = parent.arguments[0]?.properties?.find((property) => keyOf(property) === "length")
      if (length && countsOf(length.value).includes(count)) return true
    }
    return false
  }

  function inspectValue(node, origin, key, field) {
    const { parent } = locations.get(origin)
    const holder = locations.get(parent)?.parent
    const coordinate = normalized.has(key) && !(holder?.type === "Property" && keyOf(holder) === "box")
    const value = constant(node)
    const allowance = allowances.get(node)
    if (allowance === "fact") return
    if (typeof value === "number") {
      if (
        value !== 0 &&
        (field === "geometry" || /^strokes?$/i.test(key)) &&
        !(allowance !== "count" && coordinate && [0.5, 1].includes(Math.abs(value)))
      )
        record(node, key, value)
      return
    }
    if (typeof value === "string") {
      if ((field === "path" && numericPath(value) && !inPartSettings(node)) || (field === "paint" && hex.test(value)))
        record(node, key, value)
      return
    }
    if (node.type !== "BinaryExpression" || field !== "geometry") return
    for (const count of countsOf(node))
      if (!(coordinate && node.operator === "/" && repeatsFrom(origin, count))) record(count, key, constant(count))
  }

  function inPartSettings(node) {
    for (let parent = locations.get(node).parent; parent; parent = locations.get(parent).parent) {
      if (parent.type !== "Property" || keyOf(parent) !== "settings") continue
      const definition = locations.get(locations.get(parent).parent).parent
      if (definition?.type === "CallExpression" && definition.callee.name === "definePart") return true
    }
    return false
  }

  function within(node, ancestor) {
    for (let each = node; each; each = locations.get(each).parent) if (each === ancestor) return true
    return false
  }

  function inspectProperty(node) {
    const key = keyOf(node)
    const field = fieldOf(key)
    if (!field) return
    if (node.value.type === "ObjectExpression" && !/^padding/i.test(key) && field !== "paint") return
    for (const value of leaves(node.value))
      if (allowances.get(value) !== "data" || !within(value, node)) inspectValue(value, node, key, field)
  }

  function inspectArithmetic(node) {
    if (allowances.has(node)) return
    const { left, right, operator } = node
    if (
      operator === "/" &&
      leaves(left).some((value) => allowances.get(value) !== "fact") &&
      typeof resolvedConstant(left) === "number"
    )
      for (const count of countsOf(right)) record(count, "position", constant(count))
    if (operator === "*")
      for (const [measure, multiplier] of [
        [left, right],
        [right, left],
      ])
        if (readsDimension(measure)) for (const count of countsOf(multiplier)) record(count, "size", constant(count))
  }

  for (const file of files) {
    if (file.errors.length > 0)
      found.push({ source: "definition", where: file.where, field: "parse", value: file.errors[0].message })
    for (const node of file.nodes) {
      if (node.type === "Property") inspectProperty(node)
      if (node.type === "BinaryExpression") inspectArithmetic(node)
      if (
        node.type === "Literal" &&
        typeof node.value === "number" &&
        !arithmetic.has(node.value) &&
        !allowances.has(node)
      )
        record(node, node.raw, node.value)
    }
  }
  return found
}

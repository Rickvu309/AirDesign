import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { parseSync, visitorKeys } from "oxc-parser"

export const tasteDir = "packages/taste/src"
export const treeDir = `${tasteDir}/tree`
export const factsFile = `${treeDir}/fixed-facts.ts`
export const variableFiles = "packages/taste/files/variables/"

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

export const numberText = /^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?(?:%|px|pt|em|rem)?\s*$/i
export const operators = {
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
export const qualifiedName = (key) => typeof key === "string" && /^[a-zA-Z][\w]*\..+/.test(key)
export const wrappers = new Set([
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
export const keyOf = (node) =>
  node.computed ? (node.key?.value ?? node.property?.value) : nameOf(node.key ?? node.property)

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
      if (node.id) bind(node.type === "FunctionDeclaration" ? scope : childScope, node.id, { node })
      for (const param of node.params) bind(childScope, param, { parameter: param })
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
    const json = where.endsWith(".json")
    const raw = readFileSync(full, "utf8")
    const script = json ? `export default (${raw})` : raw
    const { program, errors } = parseSync(json ? `${where}.js` : where, script, { preserveParens: false })
    const file = { where, script, errors, json, nodes: [], exports: new Map(), imports: new Set(), stars: [] }
    files.set(where, file)
    if (errors.length > 0) return file
    file.scope = walkProgram(program, (node, parent, scope) => {
      locations.set(node, { file, parent, scope })
      if (checkedNodes.has(node.type)) file.nodes.push(node)
      if (node.type === "ImportExpression" && node.source.type === "Literal") {
        const from = importPath(where, node.source.value)
        if (from) file.imports.add(from)
      }
    })
    for (const item of program.body) {
      const from = importPath(where, item.source?.value)
      if (from && item.exportKind !== "type" && item.importKind !== "type") file.imports.add(from)
      if (item.type === "ImportDeclaration" && item.importKind !== "type")
        for (const specifier of item.specifiers.filter((each) => each.importKind !== "type")) {
          const name = specifier.type === "ImportNamespaceSpecifier" ? "*" : (nameOf(specifier.imported) ?? "default")
          bind(file.scope, specifier.local, { from, name })
        }
      if (item.type === "ExportDefaultDeclaration") file.exports.set("default", { node: item.declaration })
      if (item.type === "ExportAllDeclaration" && from) file.stars.push(from)
      if (item.type !== "ExportNamedDeclaration" || item.exportKind === "type") continue
      if (item.declaration?.type === "FunctionDeclaration" && item.declaration.id)
        file.exports.set(item.declaration.id.name, { local: item.declaration.id.name })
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
    if (from.startsWith("../")) return undefined
    if (from.endsWith(".js")) return load(from.slice(0, -3) + ".ts") ?? load(from)
    if (path.extname(from) === "") return load(from + ".ts") ?? load(from + "/index.ts")
    return load(from)
  }
  const reachable = (paths) => {
    const visited = new Set()
    function visit(file) {
      if (!file || visited.has(file)) return
      visited.add(file)
      for (const from of file.imports) visit(resolve(from))
    }
    for (const where of paths) visit(load(where))
    return visited
  }
  return { reachable, resolve, locations }
}

export function definitionSources(root) {
  const { reachable, resolve, locations } = sourceFiles(root)
  const allowances = new WeakMap()
  const seen = new Set()
  const variableReads = new WeakSet()

  const bindingOf = (scope, name) => {
    for (let each = scope; each !== undefined; each = each.parent) {
      if (each.names.has(name)) return each.names.get(name)
    }
  }
  const origin = ({ from, name } = {}) => {
    const seen = new Set()
    while (from !== undefined && !seen.has(`${from}:${name}`)) {
      seen.add(`${from}:${name}`)
      const entry = resolve(from)?.exports.get(name)
      if (entry?.from === undefined) break
      ;({ from, name } = entry)
    }
    return { from, name }
  }
  const bindingFor = (node) => {
    const binding = bindingOf(locations.get(node).scope, node.name)
    return binding?.from === undefined ? binding : { ...binding, ...origin(binding) }
  }
  const globalName = (node, name) => node?.type === "Identifier" && node.name === name && !bindingFor(node)
  const mathCall = (node) =>
    node.type === "CallExpression" && node.callee.type === "MemberExpression" && globalName(node.callee.object, "Math")

  const constructorOf = (node) => {
    if (node.callee.type !== "Identifier") return undefined
    const { scope, file } = locations.get(node)
    const { name, from } = origin(bindingOf(scope, node.callee.name))
    if (file.where === factsFile && node.callee.name === "facts") return { data: [0], kind: "fact" }
    if (file.where === `${treeDir}/block-props.ts` && node.callee.name === "counts" && !from)
      return { data: [0], kind: "count" }
    if (!from || ![tasteDir, treeDir].includes(path.posix.dirname(from))) return undefined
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
      case "Identifier": {
        const values = fromBinding(bindingFor(node), keys)
        return values.length || keys.length ? values : [node]
      }
      case "MemberExpression": {
        const key = node.computed ? resolvedConstant(node.property) : keyOf(node)
        const values = key === "length" ? [] : leaves(node.object, [key, ...keys])
        if (
          qualifiedName(key) &&
          values.length > 0 &&
          values.every((value) => locations.get(value).file.where.startsWith(variableFiles))
        ) {
          variableReads.add(node)
          return keys.length === 0 ? [node] : []
        }
        return values.length || keys.length ? values : [node]
      }
      case "CallExpression": {
        const constructor = constructorOf(node)
        if (constructor?.kind !== "fact" && constructor?.kind !== "count") {
          if (node.arguments.length === 0) {
            const values = leaves(node.callee).flatMap((callee) =>
              returnsOf(callee).flatMap((value) => leaves(value, keys)),
            )
            if (values.length) return values
          }
          return keys.length === 0 ? [node] : []
        }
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
        if (keys[0] === "length") return [node]
        return keys.length === 0
          ? node.elements.flatMap((element) => leaves(element))
          : node.elements.flatMap((element, index) =>
              keys[0] === undefined || Number(keys[0]) === index ? leaves(element, keys.slice(1)) : [],
            )
      case "SpreadElement":
        return leaves(node.argument, keys)
      default:
        if (keys[0] === "length" && node.type === "Literal" && typeof node.value === "string") return [node]
        return keys.length === 0 ? [node] : []
    }
  }

  function returnsOf(node) {
    if (!functionScopes.has(node.type)) return []
    if (node.expression) return [node.body]
    const values = []
    function visit(statement) {
      if (functionScopes.has(statement.type) || statement.type.startsWith("TS")) return
      if (statement.type === "ReturnStatement" && statement.argument) values.push(statement.argument)
      else
        for (const key of visitorKeys[statement.type] ?? []) {
          const child = statement[key]
          if (Array.isArray(child)) {
            for (const each of child) if (isNode(each)) visit(each)
          } else if (isNode(child)) visit(child)
        }
    }
    visit(node.body)
    return values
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
      const input = resolvedConstant(node.argument)
      if (typeof input === "number" || (typeof input === "string" && numberText.test(input))) {
        const value = Number(input)
        return node.operator === "-" ? -value : node.operator === "~" ? ~value : value
      }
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
    if (mathCall(node)) {
      const operation = keyOf(node.callee)
      const values = node.arguments.map(resolvedConstant)
      if (
        operation !== "random" &&
        Object.hasOwn(Math, operation) &&
        typeof Math[operation] === "function" &&
        values.every((value) => typeof value === "number")
      )
        return Math[operation](...values)
    }
    if (node.type === "CallExpression" && node.callee.type === "MemberExpression" && keyOf(node.callee) === "join") {
      const { object } = node.callee
      const separator = node.arguments.length === 0 ? "," : resolvedConstant(node.arguments[0])
      if (object.type === "ArrayExpression" && typeof separator === "string") {
        const values = object.elements.map(resolvedConstant)
        if (values.every((value) => typeof value === "string" || typeof value === "number"))
          return values.join(separator)
      }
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

  return {
    reachable,
    locations,
    bindingFor,
    mathCall,
    collectAllowances,
    allowances,
    variableReads,
    leaves,
    constant,
    resolvedConstant,
  }
}

import fs from "node:fs"
import path from "node:path"
import { parseSync } from "oxc-parser"
import { worktreeFiles } from "../shared/git-files.mjs"

const productGlobs = ["apps/*/src", "packages/*/src"]
const sourceExtensions = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".mts", ".jsx"])

export const isProductFile = (file) =>
  sourceExtensions.has(path.extname(file)) &&
  !file.endsWith(".d.ts") &&
  !/\.(test|spec|property\.test)\.[cm]?[jt]sx?$/.test(file) &&
  !file.split("/").some((part) => part === "testing" || part === "tests" || part === "node_modules" || part === "dist")

export const productFiles = (root) =>
  worktreeFiles(
    root,
    productGlobs.map((glob) => `:(glob)${glob}/**`),
  ).filter(isProductFile)

const workspaceDependencies = (root, folder) => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, folder, "package.json"), "utf8"))
  return Object.entries({ ...manifest.dependencies, ...manifest.devDependencies })
    .filter(([name, version]) => name.startsWith("@airdesign/") && String(version).startsWith("workspace:"))
    .map(([name]) => `packages/${name.slice("@airdesign/".length)}`)
    .filter((dependency) => fs.existsSync(path.join(root, dependency, "package.json")))
}

export const apiReach = (root) => {
  const reached = new Set(["apps/api"])
  const queue = ["apps/api"]
  while (queue.length > 0) {
    for (const dependency of workspaceDependencies(root, queue.shift())) {
      if (reached.has(dependency)) continue
      reached.add(dependency)
      queue.push(dependency)
    }
  }
  return [...reached].sort().map((folder) => `${folder}/src/`)
}

export const reachedFrom = (folders) => (file) => folders.some((folder) => file.startsWith(folder))

const joined = (quasis, expressions, part, resolve) => {
  const values = expressions.map(resolve)
  if (values.some((value) => value === undefined)) return undefined
  return quasis.map((quasi, index) => `${quasi.value[part]}${values[index] ?? ""}`).join("")
}

const isStringRaw = (tag) =>
  tag.type === "MemberExpression" &&
  tag.object.type === "Identifier" &&
  tag.object.name === "String" &&
  tag.property.type === "Identifier" &&
  tag.property.name === "raw"

const moduleConstants = (program) => {
  const found = new Map()
  for (const statement of program.body) {
    const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement
    if (declaration?.type !== "VariableDeclaration" || declaration.kind !== "const") continue
    for (const declarator of declaration.declarations)
      if (declarator.id.type === "Identifier" && declarator.init) found.set(declarator.id.name, declarator.init)
  }
  return found
}

const isJoin = (node) =>
  node.type === "CallExpression" &&
  node.callee.type === "MemberExpression" &&
  !node.callee.computed &&
  node.callee.property.type === "Identifier" &&
  node.callee.property.name === "join" &&
  node.arguments.length === 1

export const constantResolver = (program) => {
  const constants = moduleConstants(program)
  const listOf = (node, seen) => {
    if (node?.type === "Identifier" && constants.has(node.name) && !seen.has(node.name))
      return listOf(constants.get(node.name), new Set([...seen, node.name]))
    if (node?.type !== "ArrayExpression") return undefined
    const items = node.elements.map((element) => resolve(element, seen))
    return items.some((item) => item === undefined) ? undefined : items
  }
  const resolve = (node, seen = new Set()) => {
    if (node === undefined || node === null) return undefined
    if (node.type === "Literal" && typeof node.value === "string") return node.value
    if (node.type === "TemplateLiteral")
      return joined(node.quasis, node.expressions, "cooked", (child) => resolve(child, seen))
    if (node.type === "TaggedTemplateExpression" && isStringRaw(node.tag))
      return joined(node.quasi.quasis, node.quasi.expressions, "raw", (child) => resolve(child, seen))
    if (node.type === "BinaryExpression" && node.operator === "+") {
      const left = resolve(node.left, seen)
      const right = resolve(node.right, seen)
      return left === undefined || right === undefined ? undefined : `${left}${right}`
    }
    if (node.type === "Identifier" && constants.has(node.name) && !seen.has(node.name))
      return resolve(constants.get(node.name), new Set([...seen, node.name]))
    if (node.type === "TSAsExpression" || node.type === "ParenthesizedExpression") return resolve(node.expression, seen)
    if (isJoin(node)) {
      const items = listOf(node.callee.object, seen)
      const separator = resolve(node.arguments[0], seen)
      return items === undefined || separator === undefined ? undefined : items.join(separator)
    }
    return undefined
  }
  return resolve
}

const isRegExpCall = (node) =>
  (node.type === "NewExpression" || node.type === "CallExpression") &&
  node.callee?.type === "Identifier" &&
  node.callee.name === "RegExp"

const lineOf = (starts, offset) => {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (starts[middle] <= offset) low = middle
    else high = middle - 1
  }
  return low + 1
}

export const regexSites = (file, source) => {
  const parsed = parseSync(file, source)
  const starts = [0]
  for (let index = 0; index < source.length; index += 1) if (source[index] === "\n") starts.push(index + 1)
  const sites = []
  const constantText = constantResolver(parsed.program)
  const visit = (node) => {
    if (node === null || typeof node !== "object") return
    if (Array.isArray(node)) {
      for (const child of node) visit(child)
      return
    }
    if (node.type === "Literal" && node.regex !== undefined) {
      sites.push({ file, line: lineOf(starts, node.start), source: node.regex.pattern, flags: node.regex.flags })
    } else if (isRegExpCall(node)) {
      const pattern = constantText(node.arguments[0])
      const flags = node.arguments.length > 1 ? constantText(node.arguments[1]) : ""
      const line = lineOf(starts, node.start)
      if (pattern !== undefined && flags !== undefined) sites.push({ file, line, source: pattern, flags })
      else sites.push({ file, line, unread: source.slice(node.start, node.end).replace(/\s+/g, " ") })
    }
    for (const key in node) if (key !== "parent") visit(node[key])
  }
  visit(parsed.program)
  return sites
}

export const productRegexSites = (root) =>
  productFiles(root).flatMap((file) => regexSites(file, fs.readFileSync(path.join(root, file), "utf8")))

export const patternKey = ({ source, flags, unread }) =>
  unread === undefined ? `/${source}/${[...flags].filter((flag) => flag !== "g").join("")}` : `unread ${unread}`

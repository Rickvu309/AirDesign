import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import {
  definitionSources,
  factsFile,
  keyOf,
  numberText,
  operators,
  qualifiedName,
  tasteDir,
  variableFiles,
  wrappers,
} from "./typed-definition-sources.mjs"

const arithmetic = new Set([0, 1, 2])
const styleFiles = "packages/taste/files/procedures/choose-style/styles/"
const themeFields = new Set(["colors", "textStyles", "effectStyles", "variables"])

const paint = /^(?:colou?r|fills?|strokes?|ink|outline|background|foreground|paint|shadow)$/i
const geometry =
  /^(?:x|y|w|h|[xy][12]|(?:min|max)?(?:width|height|[wh])|gap|(?:row|column)Gap|padding(?:Top|Right|Bottom|Left)?|inset|radius|cornerRadius|strokeWidth|weight|fontSize|size|opacity|rotation|spaceAfter|lineHeight|diameter|dx|dy|margin|thickness|offset|top|left|right|bottom)$/i
const normalized = new Set(["x", "y", "x1", "x2", "y1", "y2", "offset"])
const svgNumber = /[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?/gi
const numericPath = (value) =>
  /^\s*[mlhvcsqtaz][\d.\s,+eEmlhvcsqtaz-]+$/i.test(value) &&
  [...value.matchAll(svgNumber)].some(([number]) => ![0, 0.5, 1].includes(Number(number)))
const hex = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i

const fieldOf = (key) => {
  if (key === "d" || key === "path" || key === "pathData") return "path"
  if (paint.test(key)) return "paint"
  if (geometry.test(key) || /(?:Width|Height|Radius|Gap|Inset|Share|Divisor)$/.test(key)) return "geometry"
}

function readsDimension(node) {
  if (node.type === "Identifier")
    return geometry.test(node.name) || /(?:Width|Height|Radius|Gap|Inset)$/.test(node.name)
  if (node.type === "MemberExpression") return geometry.test(keyOf(node))
  if (node.type === "CallExpression") return node.arguments.some(readsDimension)
  return false
}

function shapeLibrary(root) {
  const registry = path.join(root, tasteDir, "shapes.ts")
  if (!existsSync(registry)) return []
  return [...readFileSync(registry, "utf8").matchAll(/from "\.\/(families\/[\w-]{1,40})\/index\.js"/g)].map(
    ([, folder]) => `${tasteDir}/${folder}/`,
  )
}

export function definitionValues(root, paths) {
  const {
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
  } = definitionSources(root)
  const library = shapeLibrary(root)
  const files = [
    ...reachable([...paths, factsFile, `${tasteDir}/placement-rules.ts`, `${tasteDir}/map-outlines.ts`]),
  ].filter((file) => !library.some((folder) => file.where.startsWith(folder)))
  for (const file of files) collectAllowances(file)
  const found = []
  const reported = new Set()

  function record(node, field, value, kind) {
    if (reported.has(node)) return
    reported.add(node)
    const { file } = locations.get(node)
    const line = file.script.slice(0, node.start).split("\n").length
    found.push({ source: "definition", where: `${file.where}:${line}`, field, value, kind })
  }

  function reportExpression(node, key, kind) {
    const { file } = locations.get(node)
    record(node, key, file.script.slice(node.start, node.end), kind)
  }

  function scalarInputs(node) {
    return leaves(node).flatMap((value) => {
      if (value.type === "BinaryExpression" && Object.hasOwn(operators, value.operator))
        return [...scalarInputs(value.left), ...scalarInputs(value.right)]
      if (value.type === "UnaryExpression") return scalarInputs(value.argument)
      if (mathCall(value)) return value.arguments.flatMap(scalarInputs)
      return [value]
    })
  }

  function unsupportedInput(node) {
    if (node.type === "Identifier") return !bindingFor(node) && !["undefined", "Infinity"].includes(node.name)
    if (node.type === "MemberExpression" && keyOf(node) === "length") {
      return literalCollection(node.object)
    }
    if (node.type === "NewExpression" && node.callee.name === "Number" && !bindingFor(node.callee)) return true
    if (node.type !== "CallExpression") return false
    const { callee } = node
    if (callee.type === "MemberExpression")
      return callee.object.type === "Identifier" && !bindingFor(callee.object) && !mathCall(node)
    if (callee.type !== "Identifier") return true
    if (bindingFor(callee)) return false
    if (callee.name !== "Number") return true
    return leaves(node.arguments[0]).some((value) => value.type === "Literal" && typeof value.value !== "boolean")
  }

  function literalCollection(node) {
    return (
      leaves(node, ["length"]).some((value) => ["ArrayExpression", "Literal"].includes(value.type)) ||
      leaves(node).some(
        (value) =>
          value.type === "CallExpression" &&
          value.callee.type === "MemberExpression" &&
          literalCollection(value.callee.object),
      )
    )
  }

  function repeatsParameter(node) {
    const occurrences = new Map()
    function repeated(expression) {
      if (wrappers.has(expression.type)) return repeated(expression.expression)
      if (expression.type === "BinaryExpression" && Object.hasOwn(operators, expression.operator))
        return repeated(expression.left) || repeated(expression.right)
      if (mathCall(expression)) return expression.arguments.some(repeated)
      if (expression.type !== "Identifier") return false
      const binding = bindingFor(expression)
      if (!binding?.parameter) {
        const values = leaves(expression)
        return values.length === 1 && values[0] !== expression && values[0].type === "Identifier" && repeated(values[0])
      }
      const count = (occurrences.get(binding) ?? 0) + 1
      occurrences.set(binding, count)
      return count > 2
    }
    return repeated(node)
  }

  function arithmeticOffset(node) {
    if (node.type === "BinaryExpression" && ["+", "-"].includes(node.operator)) {
      const left = arithmeticOffset(node.left)
      const right = arithmeticOffset(node.right)
      return node.operator === "+" ? left + right : left - right
    }
    const [value, ...alternatives] = leaves(node)
    return alternatives.length === 0 &&
      value?.type === "Literal" &&
      !allowances.has(value) &&
      typeof value.value === "number"
      ? value.value
      : 0
  }

  function inPlot(node) {
    const { parent } = locations.get(node)
    const holder = locations.get(parent)?.parent
    return holder?.type === "Property" && keyOf(holder) === "plot" && ["x", "y"].includes(keyOf(node))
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
    if (allowance === "fact" && !inPlot(origin)) {
      record(node, key, value, "fact")
      return
    }
    if (typeof value === "number") {
      if (
        value !== 0 &&
        (field === "geometry" || (field === "paint" && origin.value === node)) &&
        !inPlot(origin) &&
        !(allowance !== "count" && coordinate && [0.5, 1].includes(Math.abs(value)))
      )
        record(node, key, value, allowance === "count" ? "count" : "number")
      return
    }
    if (typeof value === "string") {
      const kind =
        field === "path" && numericPath(value) && !inPartSettings(node) && !blockOutline(node, value)
          ? "path"
          : field === "paint" && hex.test(value)
            ? "colour"
            : (field === "geometry" || field === "paint") && numberText.test(value)
              ? "number-text"
              : undefined
      if (kind !== undefined) record(node, key, value, kind)
      return
    }
    if (
      field === "path" &&
      node.type === "TemplateLiteral" &&
      !inPartSettings(node) &&
      numericPath(node.quasis.map(({ value }) => value.cooked).join("0"))
    ) {
      reportExpression(node, key, "path-template")
      return
    }
    if (variableReads.has(node)) return
    const inputs = scalarInputs(node)
    if (
      inputs.some(unsupportedInput) ||
      (node.type === "BinaryExpression" && (repeatsParameter(node) || Math.abs(arithmeticOffset(node)) > 2))
    ) {
      reportExpression(node, key, "expression")
    }
    if (!inPlot(origin))
      for (const input of inputs) if (allowances.get(input) === "fact") record(input, key, constant(input), "fact")
    if (node.type !== "BinaryExpression" || field !== "geometry") return
    for (const count of countsOf(node))
      if (!(coordinate && node.operator === "/" && repeatsFrom(origin, count)))
        record(count, key, constant(count), "count")
  }

  function inPartSettings(node) {
    for (let parent = locations.get(node).parent; parent; parent = locations.get(parent).parent) {
      if (parent.type !== "Property" || keyOf(parent) !== "settings") continue
      const definition = locations.get(locations.get(parent).parent).parent
      if (definition?.type !== "CallExpression" || definition.callee.type !== "Identifier") continue
      const binding = bindingFor(definition.callee)
      if (
        binding?.name === "definePart" &&
        binding.from?.replace(/\.ts$/, ".js") === `${tasteDir}/parts/define-part.js`
      )
        return true
    }
    return false
  }

  function blockOutline(node, outline) {
    if ([...outline.matchAll(svgNumber)].some(([number]) => Number(number) < 0 || Number(number) > 1)) return false
    for (let parent = locations.get(node).parent; parent; parent = locations.get(parent).parent) {
      if (parent.type !== "CallExpression" || parent.callee.type !== "Identifier") continue
      const binding = bindingFor(parent.callee)
      if (binding?.name === "drawBlock" && binding.from?.replace(/\.ts$/, ".js") === `${tasteDir}/tree/block-tree.js`)
        return true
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
      if (!allowances.has(value) || allowances.get(value) === "count" || !within(value, node))
        inspectValue(value, node, key, field)
  }

  function declaresNamedValues(node, file) {
    const keys = []
    for (let each = node; each; each = locations.get(each).parent)
      if (each.type === "Property") keys.unshift(keyOf(each))
    if (file.where.startsWith(variableFiles)) return keys.some(qualifiedName)
    if (!file.where.startsWith(styleFiles)) return false
    return themeFields.has(keys[keys[0] === "variants" ? 2 : 0])
  }

  function inspectArithmetic(node) {
    if (allowances.has(node)) return
    const value = constant(node)
    if (
      typeof value === "number" &&
      ![0, 0.5, 1, 2].includes(Math.abs(value)) &&
      scalarInputs(node).every((input) => arithmetic.has(input.value) && !allowances.has(input))
    ) {
      record(node, "arithmetic", value, "arithmetic")
      return
    }
    const { left, right, operator } = node
    if (
      operator === "/" &&
      leaves(left).some((value) => allowances.get(value) !== "fact") &&
      typeof resolvedConstant(left) === "number"
    )
      for (const count of countsOf(right)) record(count, "position", constant(count), "position")
    if (operator === "*")
      for (const [measure, multiplier] of [
        [left, right],
        [right, left],
      ])
        if (readsDimension(measure))
          for (const count of countsOf(multiplier)) record(count, "size", constant(count), "size")
  }

  function inReportedExpression(node) {
    for (let parent = locations.get(node).parent; parent; parent = locations.get(parent).parent)
      if (reported.has(parent)) return true
    return false
  }

  for (const file of files) {
    if (file.errors.length > 0)
      found.push({
        source: "definition",
        where: file.where,
        field: "parse",
        value: file.errors[0].message,
        kind: "parse",
      })
    for (const node of file.nodes) {
      if (node.type === "Property" && !(file.json && declaresNamedValues(node, file))) inspectProperty(node)
      if (file.json) continue
      if (node.type === "BinaryExpression") inspectArithmetic(node)
      if (
        node.type === "Literal" &&
        typeof node.value === "number" &&
        !arithmetic.has(node.value) &&
        !allowances.has(node) &&
        !inReportedExpression(node)
      )
        record(node, node.raw, node.value, "literal")
    }
  }
  return found
}

const doomSource = "@airdesign/doom"
const message =
  "Compare the values with sameValue from @airdesign/doom, not their JSON.stringify text: the text differs when only key order differs and costs a full write on a large deck. Keep JSON.stringify for keys, hashes, logs and bodies."
const lintedFile = /^(apps|packages|tests)\//
const equality = new Set(["===", "!==", "==", "!="])

const unwrap = (node) =>
  node?.type === "TSAsExpression" ||
  node?.type === "TSNonNullExpression" ||
  node?.type === "TSSatisfiesExpression" ||
  node?.type === "ParenthesizedExpression"
    ? unwrap(node.expression)
    : node

const variableOf = (context, node, name = node.name) => {
  for (let scope = context.sourceCode.getScope(node); scope !== null; scope = scope.upper) {
    const found = scope.set.get(name)
    if (found !== undefined && found.defs.length > 0) return found
  }
  return undefined
}

const constInit = (variable) => {
  const def = variable?.defs.length === 1 ? variable.defs[0] : undefined
  if (def?.type !== "Variable" || def.parent?.kind !== "const") return undefined
  return def.node
}

const isJsonGlobal = (context, node) =>
  node?.type === "Identifier" && node.name === "JSON" && !variableOf(context, node)

const keyName = (member) =>
  member.computed ? (member.property.type === "Literal" ? member.property.value : undefined) : member.property.name

const isStringify = (context, callee) => {
  const node = unwrap(callee)
  if (node?.type === "MemberExpression") return isJsonGlobal(context, node.object) && keyName(node) === "stringify"
  if (node?.type !== "Identifier") return false
  const declarator = constInit(variableOf(context, node))
  if (declarator === undefined) return false
  if (declarator.id.type === "Identifier") return declarator.init !== null && isStringify(context, declarator.init)
  if (declarator.id.type !== "ObjectPattern" || !isJsonGlobal(context, declarator.init)) return false
  return declarator.id.properties.some(
    (property) =>
      property.type === "Property" &&
      !property.computed &&
      property.key.name === "stringify" &&
      property.value.type === "Identifier" &&
      property.value.name === node.name,
  )
}

const returnsOf = (keys, body) => {
  const found = []
  const walk = (node) => {
    if (node === null || typeof node !== "object") return
    if (Array.isArray(node)) return node.forEach(walk)
    if (node.type === "ReturnStatement") found.push(node.argument)
    if (/Function/.test(node.type)) return
    for (const key of keys[node.type] ?? []) walk(node[key])
  }
  for (const key of keys[body.type] ?? []) walk(body[key])
  return found
}

const functionOf = (context, node) => {
  const variable = variableOf(context, node)
  const def = variable?.defs.length === 1 ? variable.defs[0] : undefined
  if (def?.type === "FunctionName") return def.node
  const init = constInit(variable)?.init
  return init?.type === "ArrowFunctionExpression" || init?.type === "FunctionExpression" ? init : undefined
}

const jsonText = (context, raw, seen = new Set()) => {
  const node = unwrap(raw)
  if (node === undefined || node === null || seen.has(node)) return undefined
  seen.add(node)
  if (node.type === "CallExpression") {
    if (isStringify(context, node.callee)) return { call: node }
    const callee = unwrap(node.callee)
    const made = callee?.type === "Identifier" ? functionOf(context, callee) : undefined
    if (made === undefined) return undefined
    if (made.expression) return jsonText(context, made.body, seen) && {}
    const returned = returnsOf(context.sourceCode.visitorKeys, made.body)
    return returned.length > 0 && returned.every((each) => jsonText(context, each, seen)) ? {} : undefined
  }
  if (node.type === "Identifier") {
    const declarator = constInit(variableOf(context, node))
    return declarator?.id.type === "Identifier" && jsonText(context, declarator.init, seen) ? {} : undefined
  }
  if (node.type === "TemplateLiteral" && node.expressions.length > 0)
    return node.expressions.every((each) => jsonText(context, each, seen)) ? {} : undefined
  return undefined
}

const plainString = (node) =>
  (node.type === "Literal" && typeof node.value === "string") ||
  (node.type === "TemplateLiteral" && node.expressions.length === 0)

const onlyArgument = (call) =>
  call !== undefined && call.arguments.length === 1 && call.arguments[0].type !== "SpreadElement"
    ? call.arguments[0]
    : undefined

const helperFor = (context, node) => {
  const own = variableOf(context, node, "sameValue")
  if (own !== undefined) {
    const def = own.defs[0]
    return def?.type === "ImportBinding" && def.node.imported?.name === "sameValue" ? { name: "sameValue" } : undefined
  }
  const program = context.sourceCode.ast
  const doomImports = program.body.filter(
    (each) => each.type === "ImportDeclaration" && each.source.value === doomSource && each.importKind !== "type",
  )
  const space = doomImports
    .flatMap((each) => each.specifiers)
    .find((specifier) => specifier.type === "ImportNamespaceSpecifier")
  if (space !== undefined) return { name: `${space.local.name}.sameValue` }
  const named = doomImports.find(
    (each) =>
      each.specifiers.length > 0 &&
      each.specifiers.every((specifier) => specifier.type === "ImportSpecifier" && specifier.importKind !== "type"),
  )
  if (named === undefined) return undefined
  return { name: "sameValue", after: named.specifiers.at(-1) }
}

const rule = {
  meta: {
    type: "problem",
    fixable: "code",
    docs: { description: "Compare values with Doom's sameValue, never by their JSON.stringify text." },
  },
  create(context) {
    const filename = String(context.filename ?? "").replaceAll("\\", "/")
    const relative = filename.slice(filename.search(/(?:^|\/)(apps|packages|tests|tooling)\//) + 1)
    if (!lintedFile.test(relative) || !context.sourceCode.text.includes("stringify")) return {}
    return {
      BinaryExpression(node) {
        if (!equality.has(node.operator)) return
        const left = jsonText(context, node.left)
        const right = jsonText(context, node.right)
        const literal =
          (left !== undefined && plainString(node.right)) || (right !== undefined && plainString(node.left))
        if ((left === undefined || right === undefined) && !literal) return
        const one = onlyArgument(left?.call)
        const two = onlyArgument(right?.call)
        const helper = one !== undefined && two !== undefined ? helperFor(context, node) : undefined
        if (helper === undefined) return context.report({ node, message })
        const text = context.sourceCode.getText.bind(context.sourceCode)
        const negated = node.operator.startsWith("!") ? "!" : ""
        context.report({
          node,
          message,
          fix: (fixer) => [
            fixer.replaceText(node, `${negated}${helper.name}(${text(one)}, ${text(two)})`),
            ...(helper.after === undefined ? [] : [fixer.insertTextAfter(helper.after, ", sameValue")]),
          ],
        })
      },
    }
  },
}

export default rule

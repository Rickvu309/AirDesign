const doomSource = "@airdesign/doom"
const message =
  'Classify the key with cellOf from @airdesign/doom and switch on cell.kind: a raw "hand.", "values.", "definitions.", "film." or "theme." test on a write or cell key forgets the other kinds of stored cell.'
const lintedFile = /^(apps|packages|tests)\//
const exempt = new Set(["packages/doom/src/model/cell-kinds.ts", "packages/doom/src/tests/cell-kinds.test.ts"])
const kinds = { hand: "mark", values: "value", definitions: "definition", film: "film", theme: "theme" }
const families = Object.keys(kinds)
const switchMessage =
  "End a switch over cell kinds with `default: return unclassified(cell)`, so a kind it does not name fails to build instead of taking the default."
const cellKindNames = new Set([
  "field",
  "type",
  "parent",
  "link",
  "binding",
  "mark",
  "value",
  "definition",
  "theme",
  "whole",
])
const onlyCellKinds = new Set(["binding", "mark", "definition", "whole"])
const prefixRegex = new RegExp(`^\\^\\(?(?:\\?:)?(?:${families.join("|")})(?:\\\\\\.|\\b)`)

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

const stringOf = (context, raw) => {
  const node = unwrap(raw)
  if (node?.type === "Literal" && typeof node.value === "string") return node.value
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) return node.quasis[0].value.cooked
  if (node?.type !== "Identifier") return undefined
  const def = variableOf(context, node)?.defs
  const declarator = def?.length === 1 && def[0].type === "Variable" ? def[0].node : undefined
  return declarator?.parent?.kind === "const" && declarator.id.type === "Identifier"
    ? stringOf(context, declarator.init)
    : undefined
}

const callsUnclassified = (node) => {
  const call = unwrap(
    node?.type === "ReturnStatement"
      ? node.argument
      : node?.type === "ExpressionStatement"
        ? node.expression
        : undefined,
  )
  const callee = call?.type === "CallExpression" ? unwrap(call.callee) : undefined
  return (
    (callee?.type === "Identifier" && callee.name === "unclassified") ||
    (callee?.type === "MemberExpression" && keyName(callee) === "unclassified")
  )
}

const cutsKey = (raw) => {
  const node = unwrap(raw)
  if (
    node?.type === "MemberExpression" &&
    node.computed &&
    node.property.type === "Literal" &&
    node.property.value === 0
  ) {
    const call = unwrap(node.object)
    return (
      call?.type === "CallExpression" && call.callee.type === "MemberExpression" && keyName(call.callee) === "split"
    )
  }
  if (node?.type !== "CallExpression" || unwrap(node.callee)?.type !== "MemberExpression") return false
  const name = keyName(unwrap(node.callee))
  if (["slice", "substring", "substr"].includes(name)) return true
  const inner = unwrap(unwrap(node.callee).object)
  return (
    name === "at" &&
    inner?.type === "CallExpression" &&
    inner.callee.type === "MemberExpression" &&
    keyName(inner.callee) === "split"
  )
}

const familyOf = (text) => families.find((family) => text === family || text.startsWith(`${family}.`))

const keyName = (member) =>
  member.computed ? (member.property.type === "Literal" ? member.property.value : undefined) : member.property.name

const classifierFor = (context, node) => {
  const own = variableOf(context, node, "cellOf")
  if (own !== undefined) return own.defs[0]?.type === "ImportBinding" ? { name: "cellOf" } : undefined
  const doomImports = context.sourceCode.ast.body.filter(
    (each) => each.type === "ImportDeclaration" && each.source.value === doomSource && each.importKind !== "type",
  )
  const space = doomImports
    .flatMap((each) => each.specifiers)
    .find((specifier) => specifier.type === "ImportNamespaceSpecifier")
  if (space !== undefined) return { name: `${space.local.name}.cellOf` }
  const named = doomImports.find(
    (each) =>
      each.specifiers.length > 0 &&
      each.specifiers.every((specifier) => specifier.type === "ImportSpecifier" && specifier.importKind !== "type"),
  )
  return named === undefined ? undefined : { name: "cellOf", after: named.specifiers.at(-1) }
}

const rule = {
  meta: {
    type: "problem",
    fixable: "code",
    docs: { description: "Classify write and cell keys with Doom's cellOf, never by a raw family prefix." },
  },
  create(context) {
    const filename = String(context.filename ?? "").replaceAll("\\", "/")
    const relative = filename.slice(filename.search(/(?:^|\/)(apps|packages|tests|tooling)\//) + 1)
    if (!lintedFile.test(relative) || exempt.has(relative)) return {}
    return {
      CallExpression(node) {
        const callee = unwrap(node.callee)
        if (callee?.type !== "MemberExpression" || node.arguments.length === 0) return
        const named = keyName(callee)
        if (named !== "startsWith" && named !== "indexOf") return
        const text = stringOf(context, node.arguments[0])
        const family = text === undefined ? undefined : familyOf(text)
        if (family === undefined) return
        if (named === "indexOf" || node.arguments.length !== 1) return context.report({ node, message })
        const helper = text === `${family}.` ? classifierFor(context, node) : undefined
        if (helper === undefined || callee.optional || node.optional) return context.report({ node, message })
        const subject = context.sourceCode.getText(callee.object)
        const negated = node.parent?.type === "UnaryExpression" && node.parent.operator === "!"
        const tested = `${helper.name}(${subject})?.kind ${negated ? "!==" : "==="} "${kinds[family]}"`
        context.report({
          node,
          message,
          fix: (fixer) => [
            fixer.replaceText(negated ? node.parent : node, `(${tested})`),
            ...(helper.after === undefined ? [] : [fixer.insertTextAfter(helper.after, ", cellOf")]),
          ],
        })
      },
      BinaryExpression(node) {
        if (!["===", "!==", "==", "!="].includes(node.operator)) return
        for (const [side, other] of [
          [node.left, node.right],
          [node.right, node.left],
        ]) {
          const text = stringOf(context, side)
          if (text === undefined || familyOf(text) === undefined) continue
          if (text.endsWith(".") || (families.includes(text) && cutsKey(other)))
            return context.report({ node, message })
        }
      },
      SwitchStatement(node) {
        const labels = node.cases.flatMap((each) =>
          each.test?.type === "Literal" && typeof each.test.value === "string" ? [each.test.value] : [],
        )
        const cellSwitch =
          labels.length >= 2 &&
          labels.every((label) => cellKindNames.has(label)) &&
          labels.some((label) => onlyCellKinds.has(label))
        if (!cellSwitch) return
        const fallback = node.cases.find((each) => each.test === null)
        if (fallback === undefined || !fallback.consequent.some(callsUnclassified))
          context.report({ node: fallback ?? node, message: switchMessage })
      },
      MemberExpression(node) {
        if (keyName(node) !== "length") return
        const text = stringOf(context, node.object)
        if (text !== undefined && familyOf(text) !== undefined && text.endsWith(".")) context.report({ node, message })
      },
      Literal(node) {
        const call = node.parent?.parent
        const tested =
          node.parent?.type === "MemberExpression" &&
          node.parent.object === node &&
          ["test", "exec"].includes(keyName(node.parent)) &&
          call?.type === "CallExpression"
        if (tested && prefixRegex.test(node.regex?.pattern ?? "")) context.report({ node, message })
      },
    }
  },
}

export default rule

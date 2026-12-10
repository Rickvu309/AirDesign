const message =
  "Build a RegExp only from literals and module constants: compile it once at module level, or match the data with indexOf, startsWith or a Set; a pattern built from text a person or agent wrote can backtrack without end."

const functionTypes = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"])
const loadTimeMethods = new Set(["map", "flatMap", "forEach", "filter", "reduce", "find", "some", "every"])
const wrappers = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression", "ParenthesizedExpression"])

const isTestFile = (context) => {
  const filename = String(context.filename ?? context.getFilename?.() ?? "").replaceAll("\\", "/")
  return /\.(test|spec)\.[cm]?[jt]sx?$/u.test(filename) || /\/(testing|tests)\//u.test(filename)
}

const patternNames = (pattern, into) => {
  if (pattern === null || pattern === undefined) return into
  if (pattern.type === "Identifier") into.add(pattern.name)
  else if (pattern.type === "AssignmentPattern") patternNames(pattern.left, into)
  else if (pattern.type === "RestElement") patternNames(pattern.argument, into)
  else if (pattern.type === "ArrayPattern") for (const element of pattern.elements) patternNames(element, into)
  else if (pattern.type === "ObjectPattern")
    for (const property of pattern.properties)
      patternNames(property.type === "RestElement" ? property : property.value, into)
  else if (pattern.type === "TSParameterProperty") patternNames(pattern.parameter, into)
  return into
}

const declarationNames = (statement, into, kinds) => {
  const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement
  if (declaration?.type === "VariableDeclaration") {
    if (kinds === undefined || kinds.has(declaration.kind))
      for (const declarator of declaration.declarations) patternNames(declarator.id, into)
  } else if (declaration?.type === "FunctionDeclaration" || declaration?.type === "ClassDeclaration") {
    if (declaration.id) into.add(declaration.id.name)
  } else if (declaration?.type === "ImportDeclaration") {
    for (const specifier of declaration.specifiers) into.add(specifier.local.name)
  }
  return into
}

const boundIn = (scope) => {
  const names = new Set()
  if (functionTypes.has(scope.type)) {
    for (const parameter of scope.params) patternNames(parameter, names)
    if (scope.type === "FunctionExpression" && scope.id) names.add(scope.id.name)
    if (scope.body?.type === "BlockStatement")
      for (const statement of scope.body.body) declarationNames(statement, names)
  } else if (scope.type === "BlockStatement" || scope.type === "StaticBlock") {
    for (const statement of scope.body) declarationNames(statement, names)
  } else if (scope.type === "CatchClause") {
    patternNames(scope.param, names)
  } else if (scope.type === "ForStatement" || scope.type === "ForInStatement" || scope.type === "ForOfStatement") {
    const head = scope.type === "ForStatement" ? scope.init : scope.left
    if (head?.type === "VariableDeclaration") declarationNames(head, names)
  }
  return names
}

const topNames = (program, kinds) => {
  const names = new Set()
  for (const statement of program.body) declarationNames(statement, names, kinds)
  return names
}

const unwrapped = (node) => (wrappers.has(node?.type) ? unwrapped(node.expression) : node)

const insideFunction = (node) => {
  for (let at = node.parent; at; at = at.parent) if (functionTypes.has(at.type)) return true
  return false
}

const loadTimeCallback = (fn, constants) => {
  const call = fn.parent
  if (call?.type !== "CallExpression" || !call.arguments.includes(fn)) return false
  const callee = unwrapped(call.callee)
  if (callee?.type !== "MemberExpression" || callee.computed || !loadTimeMethods.has(callee.property.name)) return false
  const list = unwrapped(callee.object)
  const constantList = list?.type === "ArrayExpression" || (list?.type === "Identifier" && constants.has(list.name))
  return constantList && !insideFunction(call)
}

const isReference = (node) => {
  const parent = node.parent
  if (parent?.type === "MemberExpression" && parent.property === node && !parent.computed) return false
  if ((parent?.type === "Property" || parent?.type === "MethodDefinition") && parent.key === node && !parent.computed)
    return false
  return true
}

const skippedKeys = new Set(["parent", "type", "range", "loc", "start", "end"])

const identifiers = (node, found = []) => {
  if (node === null || typeof node !== "object") return found
  if (Array.isArray(node)) {
    for (const child of node) identifiers(child, found)
    return found
  }
  if (node.type === "Identifier" && isReference(node)) found.push(node)
  for (const key in node) if (!skippedKeys.has(key)) identifiers(node[key], found)
  return found
}

const fromData = (identifier, call, program, constants, bound) => {
  for (let scope = identifier.parent; scope && scope !== program; scope = scope.parent) {
    if (!boundIn(scope).has(identifier.name)) continue
    return !(functionTypes.has(scope.type) && loadTimeCallback(scope, constants))
  }
  if (constants.has(identifier.name)) return false
  return bound.has(identifier.name)
}

const isRegExp = (node, aliases) => {
  const callee = unwrapped(node)
  if (callee?.type === "Identifier") return callee.name === "RegExp" || aliases.has(callee.name)
  return (
    callee?.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.name === "RegExp" &&
    callee.object.type === "Identifier" &&
    (callee.object.name === "globalThis" || callee.object.name === "window")
  )
}

const usesThis = (node) => {
  if (node === null || typeof node !== "object") return false
  if (Array.isArray(node)) return node.some(usesThis)
  if (node.type === "ThisExpression") return true
  for (const key in node) if (!skippedKeys.has(key) && usesThis(node[key])) return true
  return false
}

const rule = {
  meta: {
    type: "problem",
    docs: { description: "Reject a RegExp built from anything but literals and module constants." },
  },
  create(context) {
    if (isTestFile(context)) return {}
    let program
    let constants = new Set()
    let bound = new Set()
    const aliases = new Set()
    const check = (node) => {
      if (!isRegExp(node.callee, aliases) || program === undefined) return
      const spread = node.arguments.some((argument) => argument.type === "SpreadElement")
      const self = insideFunction(node) && usesThis(node.arguments)
      const used = node.arguments.flatMap((argument) => identifiers(argument))
      if (spread || self || used.some((identifier) => fromData(identifier, node, program, constants, bound)))
        context.report({ node, message })
    }
    const alias = (declarator) => {
      if (declarator.id?.type === "Identifier" && isRegExp(declarator.init, aliases)) aliases.add(declarator.id.name)
    }
    return {
      Program(node) {
        program = node
        constants = topNames(node, new Set(["const"]))
        bound = topNames(node)
        for (const statement of node.body) {
          const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement
          if (declaration?.type === "VariableDeclaration")
            for (const declarator of declaration.declarations) alias(declarator)
        }
      },
      VariableDeclarator: alias,
      NewExpression: check,
      CallExpression: check,
    }
  },
}

export default rule

const message =
  "Put deck words in an agent's answer only through quote() or verbatim() from @airdesign/taste (tree/deck-words.ts), which mark them as data; words spliced bare can read as instructions."

const quoters = new Set(["quote", "verbatim"])
const wordFields = new Set(["name", "text", "chars", "label", "title", "subtitle", "words"])
const deckThings =
  /^(node|nodes|layer|layers|part|parts|target|slide|slides|deck|item|items|element|elements|child|children|row|rows|step|steps|stage|stages|site|sites|pool|pools|product|port|stray|unknown|empty|control|scope|lane|lanes|zone|zones|cell|cells|card|cards|link|links|twin|first|peer|picked|said|one|other|before|after|from|to|source|consumer|service|services|account|accounts|tier|tiers|region|regions)$/u
const wordReaders = new Set(["nameOf", "label", "labelOf", "deckName", "textToMarkdown", "wordsOf", "textOf"])
const wordKeepers = new Set([
  "trim",
  "trimStart",
  "trimEnd",
  "slice",
  "substring",
  "toLowerCase",
  "toUpperCase",
  "replace",
  "replaceAll",
  "normalize",
  "padStart",
  "padEnd",
])
const keyMethods = new Set(["get", "set", "has", "delete", "add"])
const loggers = /^(console|log|logger)$/u
const wrappers = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "ParenthesizedExpression",
  "ChainExpression",
])
const folders = /\/(packages\/(agent|taste|mcp)|apps\/api)\/src\//u
const everywhere = /\/packages\/(agent|mcp)\/src\//u
const sinkCalls = new Set([
  "refuse",
  "reject",
  "refusal",
  "refused",
  "fail",
  "BlockPropertyError",
  "Error",
  "TypeError",
  "RangeError",
])
const sinkFields = new Set([
  "note",
  "notes",
  "hint",
  "message",
  "form",
  "fix",
  "advice",
  "next",
  "reason",
  "why",
  "told",
])

const unwrapped = (node) => (wrappers.has(node?.type) ? unwrapped(node.expression) : node)

const calleeName = (callee) => {
  const bare = unwrapped(callee)
  if (bare?.type === "Identifier") return bare.name
  if (bare?.type === "MemberExpression" && !bare.computed) return bare.property.name
  return undefined
}

const rootName = (node) => {
  const bare = unwrapped(node)
  if (bare?.type === "Identifier") return bare.name
  if (bare?.type === "MemberExpression") return bare.computed ? undefined : bare.property.name
  if (bare?.type === "CallExpression") return calleeName(bare.callee)
  return undefined
}

const isDeckWords = (node) => {
  const bare = unwrapped(node)
  if (bare?.type === "MemberExpression" && !bare.computed)
    return (
      (bare.property.name === "chars" && !/(limits|checked)$/iu.test(rootName(bare.object) ?? "")) ||
      (wordFields.has(bare.property.name) && deckThings.test(rootName(bare.object) ?? ""))
    )
  if (bare?.type === "CallExpression") {
    const callee = unwrapped(bare.callee)
    if (callee?.type === "MemberExpression" && !callee.computed && wordKeepers.has(callee.property.name))
      return isDeckWords(callee.object)
    return wordReaders.has(calleeName(callee))
  }
  if (bare?.type === "LogicalExpression") return isDeckWords(bare.left) || isDeckWords(bare.right)
  if (bare?.type === "ConditionalExpression") return isDeckWords(bare.consequent) || isDeckWords(bare.alternate)
  return false
}

const isPlus = (node) => node?.type === "BinaryExpression" && node.operator === "+"
const methodOf = (call) => {
  const callee = unwrapped(call?.callee)
  return call?.type === "CallExpression" && callee?.type === "MemberExpression" && !callee.computed
    ? callee.property.name
    : undefined
}
const isConcat = (node) => methodOf(node) === "concat"
const isJoin = (node) => methodOf(node) === "join" && unwrapped(node.callee.object)?.type === "ArrayExpression"

const isContainer = (node) => node?.type === "TemplateLiteral" || isPlus(node) || isConcat(node) || isJoin(node)

const ownPieces = (text) => {
  if (text.type === "TemplateLiteral") return text.expressions
  if (isPlus(text)) return [text.left, text.right]
  if (isConcat(text)) return [text.callee.object, ...text.arguments]
  if (isJoin(text)) return unwrapped(text.callee.object).elements.filter(Boolean)
  return []
}

const piecesOf = (text) =>
  ownPieces(text).flatMap((piece) => {
    const bare = unwrapped(piece)
    if (bare?.type === "ConditionalExpression")
      return piecesOf({ type: "TemplateLiteral", expressions: [bare.consequent, bare.alternate] })
    return isContainer(bare) && bare.type !== "TemplateLiteral" ? piecesOf(bare) : [piece]
  })

const textParent = (at) => {
  const parent = at.parent
  if (!parent) return undefined
  if (
    parent.type === "TemplateLiteral" ||
    isPlus(parent) ||
    parent.type === "ConditionalExpression" ||
    parent.type === "LogicalExpression" ||
    wrappers.has(parent.type)
  )
    return parent
  if (parent.type === "ArrayExpression" && isJoin(parent.parent?.parent)) return parent
  if (isConcat(parent) && parent.arguments.includes(at)) return parent
  if (parent.type === "MemberExpression" && parent.object === at && isConcat(parent.parent)) return parent.parent
  if (parent.type === "MemberExpression" && parent.object === at && isJoin(parent.parent)) return parent.parent
  return undefined
}

const flattened = (node) => {
  for (let at = textParent(node); at; at = textParent(at)) if (isContainer(at)) return true
  return false
}

const topOf = (node) => {
  let at = node
  for (let next = textParent(at); next; next = textParent(at)) at = next
  return at
}

const placeOf = (node) => {
  const at = topOf(node)
  const parent = at.parent
  if ((parent?.type === "CallExpression" || parent?.type === "NewExpression") && parent.arguments.includes(at)) {
    const callee = unwrapped(parent.callee)
    if (sinkCalls.has(calleeName(callee))) return "sink"
    if (callee?.type === "MemberExpression" && !callee.computed) {
      if (loggers.test(rootName(callee.object) ?? "")) return "log"
      if (keyMethods.has(callee.property.name)) return "key"
    }
    return "call"
  }
  if (parent?.type === "Property" && parent.value === at && !parent.computed)
    return sinkFields.has(parent.key.name ?? parent.key.value) ? "sink" : "field"
  return "other"
}

const functionOf = (node) => {
  for (let at = node.parent; at; at = at.parent)
    if (at.type === "ArrowFunctionExpression" || at.type === "FunctionExpression" || at.type === "FunctionDeclaration")
      return at
  return undefined
}

const nameOfFunction = (fn) => {
  if (fn.type === "FunctionDeclaration") return fn.id?.name
  const parent = fn.parent
  return parent?.type === "VariableDeclarator" && parent.id.type === "Identifier" ? parent.id.name : undefined
}

const paramIndex = (identifier) => {
  const fn = functionOf(identifier)
  if (!fn) return undefined
  const index = fn.params.findIndex(
    (param) => unwrapped(param)?.type === "Identifier" && param.name === identifier.name,
  )
  const name = index < 0 ? undefined : nameOfFunction(fn)
  return name === undefined ? undefined : { name, index }
}

const hasWordsArgument = (call) =>
  call?.type === "CallExpression" &&
  !quoters.has(calleeName(call.callee)) &&
  !wordReaders.has(calleeName(call.callee)) &&
  !keyMethods.has(calleeName(call.callee)) &&
  call.arguments.some(isDeckWords)

const sayCalled =
  "Use say only as a tag, say`...`, so the compiler checks each spliced value: a list of words built by hand passes any words unquoted."

const filenameOf = (context) => String(context.filename ?? context.getFilename?.() ?? "").replaceAll("\\", "/")

const rule = {
  meta: {
    type: "problem",
    docs: { description: "Reject deck words spliced into agent-facing text without quote() or verbatim()." },
    schema: [
      {
        type: "object",
        properties: { kept: { type: "object", additionalProperties: { type: "integer" } } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const filename = filenameOf(context)
    if (!folders.test(filename) || /\.(test|spec)\.[cm]?[jt]sx?$|\/(testing|tests)\//u.test(filename)) return {}
    const wide = everywhere.test(filename)
    const file = /\/((?:apps|packages)\/.+)$/u.exec(filename)?.[1] ?? filename
    const allowed = context.options?.[0]?.kept?.[file] ?? 0
    const found = []
    const helpers = new Set()
    const calls = []
    const reads = (place) => place === "sink" || (wide && place !== "log" && place !== "key")
    const text = (node) => {
      if (node.type !== "TemplateLiteral" && flattened(node)) return
      if (node.type === "TemplateLiteral" && node.parent?.type === "TaggedTemplateExpression") return
      if (!reads(placeOf(node))) return
      for (const piece of piecesOf(node)) {
        const bare = unwrapped(piece)
        if (isDeckWords(bare) || hasWordsArgument(bare)) found.push(piece)
        else if (bare?.type === "Identifier") {
          const helper = paramIndex(bare)
          if (helper) helpers.add(`${helper.name}#${String(helper.index)}`)
        }
      }
    }
    return {
      TemplateLiteral: text,
      BinaryExpression(node) {
        if (isPlus(node)) text(node)
      },
      CallExpression(node) {
        if (isConcat(node) || isJoin(node)) text(node)
        const callee = unwrapped(node.callee)
        if (callee?.type === "Identifier" && callee.name === "say") context.report({ node, message: sayCalled })
        if (callee?.type === "Identifier")
          node.arguments.forEach((argument, index) => {
            if (isDeckWords(argument)) calls.push({ key: `${callee.name}#${String(index)}`, argument })
          })
        if (sinkCalls.has(calleeName(callee))) for (const argument of node.arguments) bare(argument)
      },
      Property(node) {
        if (!node.computed && sinkFields.has(node.key.name ?? node.key.value)) bare(node.value)
      },
      NewExpression(node) {
        if (sinkCalls.has(calleeName(node.callee))) for (const argument of node.arguments) bare(argument)
      },
      "Program:exit"(program) {
        for (const { key, argument } of calls)
          if (helpers.has(key) && !found.includes(argument.parent)) found.push(argument)
        if (found.length > allowed)
          for (const node of found)
            context.report({ node, message: `${message} This file keeps ${String(allowed)} in oxlintrc.json.` })
        else if (found.length < allowed)
          context.report({
            node: program,
            message: `${file} now splices ${String(found.length)} deck words bare, fewer than the ${String(allowed)} oxlintrc.json keeps for it under airdesign/deck-text-quoted: lower its count to ${String(found.length)}${found.length === 0 ? " by removing it" : ""}.`,
          })
      },
    }
    function bare(argument) {
      const at = unwrapped(argument)
      if (isDeckWords(at) || hasWordsArgument(at)) found.push(argument)
    }
  },
}

export default rule

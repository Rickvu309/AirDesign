const message =
  "Find a pull request by its branch only through ownPullsArgs and ownPulls in tooling/shared/own-pulls.mjs, which ask for owner:branch and drop a fork's pull request; `gh pr list --head` and a bare `pulls?head=` also answer a fork's pull request with the same branch name."

const helper = "tooling/shared/own-pulls.mjs"
const headFlags = new Set(["--head", "-H"])
const shellLookup = /\bgh\s+pr\s+list\b[^\n]*?\s(?:--head|-H)(?:[\s=]|$)/u
const queryLookup = /\/pulls\?(?:[^\s"'`]*&)?head=/u
const wrappers = new Set(["TSAsExpression", "TSSatisfiesExpression", "ParenthesizedExpression"])

const filenameOf = (context) => String(context.filename ?? context.getFilename?.() ?? "").replaceAll("\\", "/")

const textOf = (node) => {
  if (wrappers.has(node?.type)) return textOf(node.expression)
  if (node?.type === "Literal" && typeof node.value === "string") return node.value
  if (node?.type === "TemplateLiteral") return node.quasis.map((quasi) => quasi.value.cooked ?? "").join("\u0000")
  return undefined
}

const listsByHead = (elements) => {
  const words = elements.map((element) => (element === null ? undefined : textOf(element)))
  const listAt = words.findIndex((word, index) => word === "pr" && words[index + 1] === "list")
  return listAt !== -1 && words.some((word) => word !== undefined && (headFlags.has(word) || /^--head=/u.test(word)))
}

const rule = {
  meta: {
    type: "problem",
    docs: { description: "Reject looking up a pull request by its head branch outside the shared helper." },
  },
  create(context) {
    const filename = filenameOf(context)
    if (filename.endsWith(helper) || /\.test\.[cm]?[jt]s$|-harness\.mjs$|\/testing\//u.test(filename)) return {}
    const strings = (node) => {
      const text = textOf(node)
      if (text !== undefined && (shellLookup.test(text) || queryLookup.test(text))) context.report({ node, message })
    }
    return {
      ArrayExpression(node) {
        if (listsByHead(node.elements)) context.report({ node, message })
      },
      Literal: strings,
      TemplateLiteral: strings,
    }
  },
}

export default rule

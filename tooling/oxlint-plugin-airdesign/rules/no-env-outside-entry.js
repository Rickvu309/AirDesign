import { apiFile, moduleVisitors, outer, staticText, typeOnly } from "../module-reference.js"

const message =
  "Read the environment only by passing process.env whole from start.ts, setup.ts, bootstrap.ts, instrument.ts, self-host.ts, trim-history.ts or pro-waitlist.ts to its reader, then take the values as a parameter, the way startApi hands them to readStartSettings."
const readers = new Map([
  ["start.ts", { name: "startApi", source: "./start-api.js" }],
  ["setup.ts", { name: "runSetup", source: "./platform/provision.js" }],
  ["bootstrap.ts", { name: "runBootstrap", source: "./platform/provision.js" }],
  ["instrument.ts", { name: "readSentrySettings", source: "./platform/start-settings.js" }],
  ["self-host.ts", { name: "selfHostEnvironment", source: "./platform/self-host-environment.js" }],
  ["trim-history.ts", { name: "readDeckDatabase", source: "./platform/start-settings.js" }],
  ["pro-waitlist.ts", { name: "readSessionDatabase", source: "./platform/start-settings.js" }],
])
const buildMessage =
  "Read build settings only in apps/web/src/lib/build-settings.ts or apps/site/src/site/build-settings.ts, and import them from there."
const buildReaders = new Set(["web/src/lib/build-settings.ts", "site/src/site/build-settings.ts"])
const buildFile = (context) => {
  const filename = String(context.filename ?? context.getFilename?.() ?? "").replaceAll("\\", "/")
  if (/\.(test|spec)\.[cm]?[jt]sx?$/u.test(filename)) return undefined
  return /\/apps\/((?:web|site)\/(?:src|worker)\/.+)$/u.exec(filename)?.[1]
}
const modules = new Set(["process", "node:process"])
const globals = new Set(["globalThis", "global"])
const harnessFile = "testing/postgres-setup.ts"
const harnessKeys = new Set(["LD_LIBRARY_PATH", "AIRDESIGN_POSTGRES_BIN"])
const importSpecifiers = new Set(["ImportSpecifier", "ImportDefaultSpecifier", "ImportNamespaceSpecifier"])

const keyOf = (member) => (member.computed ? staticText(member.property) : member.property.name)

const isMemberOf = (parent, node) => parent?.type === "MemberExpression" && parent.object === node

const isReference = (node) => {
  const parent = node.parent
  if (importSpecifiers.has(parent?.type) || parent?.type === "TSTypeQuery" || parent?.type === "TSQualifiedName")
    return false
  if (parent?.type === "MemberExpression" && parent.property === node && !parent.computed) return false
  return !(parent?.key === node && !parent.computed)
}

const harnessAllows = (env) => {
  const top = outer(env)
  if (isMemberOf(top.parent, top)) return harnessKeys.has(keyOf(top.parent))
  return top.parent?.type === "ReturnStatement" || top.parent?.type === "SpreadElement"
}

const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Reject reading process.env in apps/api/src except whole, from an entry, into its reader, and import.meta.env in the web and site outside their build settings.",
    },
  },
  create(context) {
    const built = buildFile(context)
    if (built !== undefined)
      return buildReaders.has(built)
        ? {}
        : {
            MemberExpression(node) {
              if (node.object.type === "MetaProperty" && keyOf(node) === "env")
                context.report({ node, message: buildMessage })
            },
          }
    const file = apiFile(context)
    if (file === undefined) return {}
    const reader = readers.get(file)
    let readerName
    const noteReader = (node) => {
      if (node.source.value !== reader?.source) return
      for (const specifier of node.specifiers) {
        if (specifier.imported?.name === reader.name) readerName = specifier.local.name
      }
    }
    const passedToReader = (env) => {
      const top = outer(env)
      const call = top.parent
      if (readerName === undefined || call?.type !== "CallExpression") return false
      return call.callee.name === readerName && call.arguments.includes(top)
    }
    const checkEnv = (env) => {
      if (file === harnessFile ? harnessAllows(env) : passedToReader(env)) return
      context.report({ node: env, message })
    }
    const checkProcess = (reference) => {
      const top = outer(reference)
      if (!isMemberOf(top.parent, top)) return context.report({ node: top, message })
      const key = keyOf(top.parent)
      if (key === "env") return checkEnv(top.parent)
      if (key === undefined && reader === undefined) context.report({ node: top.parent, message })
    }
    return {
      ...moduleVisitors((node, source) => {
        if (node.type === "ImportDeclaration") noteReader(node)
        if (modules.has(source) && !typeOnly(node)) context.report({ node, message })
      }),
      Identifier(node) {
        if (node.name === "process" && isReference(node)) checkProcess(node)
      },
      MemberExpression(node) {
        if (globals.has(node.object.name) && keyOf(node) === "process") checkProcess(node)
      },
    }
  },
}

export default rule

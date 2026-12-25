import { existsSync } from "node:fs"
import { registerHooks } from "node:module"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parentPort } from "node:worker_threads"

const packages = fileURLToPath(new URL("../../../", import.meta.url))

registerHooks({
  resolve(specifier, context, next) {
    const workspace = /^@airdesign\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/.exec(specifier)
    if (workspace !== null) {
      const [, name = "", part = "index"] = workspace
      const source = [`${packages}${name}/src/${part}.ts`, `${packages}${name}/src/${part}/index.ts`].find(existsSync)
      if (source !== undefined) return { url: pathToFileURL(source).href, shortCircuit: true }
    }
    if (specifier.startsWith(".") && specifier.endsWith(".js") && context.parentURL !== undefined) {
      const source = new URL(specifier.replace(/\.js$/, ".ts"), context.parentURL)
      if (existsSync(fileURLToPath(source))) return { url: source.href, shortCircuit: true }
    }
    return next(specifier, context)
  },
})

const { blockDefinitions } = await import("../catalog/index.js")
const { BlockPropertyError, block, formats, style } = await import("../index.js")
const { BuildBudgetError, buildSteps } = await import("../tree/index.js")
const { stepsOf } = await import("../tree/testing.js")
const { capsOf } = await import("./caps.js")

const { theme } = style("consulting")!
const { size } = formats[0]!
const heldMs = 3_000
const port = parentPort!

const held = (faults: string[], name: string, what: string, build: () => void) => {
  port.postMessage({ kind: "start", what })
  const before = process.threadCpuUsage()
  build()
  const { user, system } = process.threadCpuUsage(before)
  const ms = Math.round((user + system) / 1000)
  if (ms >= heldMs) faults.push(`${name} with ${what} held the thread ${String(ms)} ms`)
}

type Counted = ReturnType<typeof stepsOf>
type Tried = (what: string, props: Readonly<Record<string, unknown>>) => Counted

const triedOnce = (faults: string[], name: string): Tried => {
  const tried = new Map<string, Counted>()
  return (what, props) => {
    const key = JSON.stringify(props)
    const before = tried.get(key)
    if (before !== undefined) return before
    held(faults, name, what, () => {
      tried.set(
        key,
        stepsOf(name, () => block(name, props, { theme, size })),
      )
    })
    return tried.get(key)!
  }
}

const refusalOf = (tried: Tried) => (field: string, value: unknown) => {
  const amount = Array.isArray(value)
    ? `${String(value.length)} items`
    : `${String(JSON.stringify(value).length)} bytes`
  const { refused } = tried(`${field} at ${amount}`, { [field]: value })
  if (refused === undefined) return undefined
  if (!(refused instanceof BlockPropertyError)) return String(refused)
  if (refused instanceof BuildBudgetError) return undefined
  return refused.field.startsWith(field) || refused.field === "props" ? refused.message : undefined
}

port.on("message", (name: string) => {
  const definition = blockDefinitions.get(name)!
  const faults: string[] = []
  const tried = triedOnce(faults, name)
  for (const { name: what, props } of capsOf(definition.props, refusalOf(tried))) {
    const { work, refused } = tried(what, props)
    if (refused instanceof BuildBudgetError) {
      if (!refused.message.startsWith(`${name}: `)) faults.push(`${name} with ${what} was refused without its name`)
    } else if (work >= buildSteps * 0.6) faults.push(`${name} with ${what} took ${String(work)} steps`)
  }
  port.postMessage({ kind: "done", faults })
})

port.postMessage({ kind: "loaded", names: [...blockDefinitions.keys()] })

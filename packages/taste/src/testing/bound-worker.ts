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

const refusalOf = (faults: string[], name: string) => (field: string, value: unknown) => {
  let said: string | undefined
  const amount = Array.isArray(value)
    ? `${String(value.length)} items`
    : `${String(JSON.stringify(value).length)} bytes`
  held(faults, name, `${field} at ${amount}`, () => {
    try {
      block(name, { [field]: value }, { theme, size })
    } catch (error) {
      if (!(error instanceof BlockPropertyError)) said = String(error)
      else if (!(error instanceof BuildBudgetError) && (error.field.startsWith(field) || error.field === "props"))
        said = error.message
    }
  })
  return said
}

port.on("message", (name: string) => {
  const definition = blockDefinitions.get(name)!
  const faults: string[] = []
  for (const { name: what, props } of capsOf(definition.props, refusalOf(faults, name))) {
    let counted: ReturnType<typeof stepsOf> | undefined
    held(faults, name, what, () => {
      counted = stepsOf(name, () => block(name, props, { theme, size }))
    })
    const { work, refused } = counted!
    if (refused instanceof BuildBudgetError) {
      if (!refused.message.startsWith(`${name}: `)) faults.push(`${name} with ${what} was refused without its name`)
    } else if (work >= buildSteps * 0.6) faults.push(`${name} with ${what} took ${String(work)} steps`)
  }
  port.postMessage({ kind: "done", faults })
})

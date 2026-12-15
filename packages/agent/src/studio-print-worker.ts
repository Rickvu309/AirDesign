import { existsSync } from "node:fs"
import { registerHooks } from "node:module"
import { extname } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parentPort } from "node:worker_threads"

export type PrintAsk = { readonly key: string; readonly meshes: readonly (readonly [string, Uint8Array])[] }
export type PrintAnswer = { readonly key: string; readonly ms: number; readonly print?: unknown }

if (extname(fileURLToPath(import.meta.url)) === ".ts") {
  const packages = fileURLToPath(new URL("../../", import.meta.url))
  registerHooks({
    resolve(specifier, context, next) {
      const workspace = /^@airdesign\/([a-z0-9-]+)$/.exec(specifier)
      const source = workspace === null ? undefined : `${packages}${workspace[1]!}/src/index.ts`
      if (source !== undefined && existsSync(source)) return { url: pathToFileURL(source).href, shortCircuit: true }
      if (specifier.startsWith(".") && specifier.endsWith(".js") && context.parentURL !== undefined) {
        const typed = new URL(specifier.replace(/\.js$/, ".ts"), context.parentURL)
        if (existsSync(fileURLToPath(typed))) return { url: typed.href, shortCircuit: true }
      }
      return next(specifier, context)
    },
  })
}

const { keepStoredMesh, studioPrints } = await import("@airdesign/taste")

const threadMs = () => {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1000
}

parentPort!.on("message", ({ key, meshes }: PrintAsk) => {
  for (const [sha256, bytes] of meshes) keepStoredMesh(sha256, bytes)
  const since = threadMs()
  let print: unknown
  try {
    print = studioPrints.printed(key)
  } catch {
    print = undefined
  }
  const answer: PrintAnswer = { key, ms: threadMs() - since, ...(print === undefined ? {} : { print }) }
  parentPort!.postMessage(answer)
})

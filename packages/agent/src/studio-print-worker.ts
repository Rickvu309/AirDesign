import { existsSync } from "node:fs"
import { registerHooks } from "node:module"
import { extname } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parentPort } from "node:worker_threads"

export type PrintAsk = { readonly id: number; readonly props: unknown; readonly deck: unknown }
export type PrintAnswer = { readonly id: number; readonly prints: readonly (readonly [string, unknown])[] }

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

const { block, studioPrints } = await import("@airdesign/taste")

const drawn = (props: unknown, deck: unknown) => {
  try {
    block("figure", props, deck as Parameters<typeof block>[2])
    return true
  } catch {
    return false
  }
}

parentPort!.on("message", ({ id, props, deck }: PrintAsk) => {
  drawn(props, deck)
  const answer: PrintAnswer = { id, prints: studioPrints.taken() }
  parentPort!.postMessage(answer)
})

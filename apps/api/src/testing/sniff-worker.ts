import { existsSync } from "node:fs"
import { registerHooks } from "node:module"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parentPort } from "node:worker_threads"

const doomSource = fileURLToPath(new URL("../../../../packages/doom/src/index.ts", import.meta.url))

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@airdesign/doom") return { url: pathToFileURL(doomSource).href, shortCircuit: true }
    if (specifier.startsWith(".") && specifier.endsWith(".js") && context.parentURL !== undefined) {
      const source = new URL(specifier.replace(/\.js$/, ".ts"), context.parentURL)
      if (existsSync(fileURLToPath(source))) return { url: source.href, shortCircuit: true }
    }
    return next(specifier, context)
  },
})

const { mediaTypeOf } = await import("@airdesign/doom")

parentPort!.on("message", (bytes: Uint8Array) => {
  parentPort!.postMessage(mediaTypeOf(bytes))
})

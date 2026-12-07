import { existsSync } from "node:fs"
import { registerHooks } from "node:module"
import { fileURLToPath, pathToFileURL } from "node:url"

const packages = fileURLToPath(new URL("../../../packages/", import.meta.url))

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

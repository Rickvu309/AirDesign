import { existsSync, realpathSync } from "node:fs"
import { registerHooks } from "node:module"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

export const ownerOf = (roots, url) => {
  if (!url?.startsWith("file:")) return undefined
  const file = fileURLToPath(url)
  return roots.filter((root) => file.startsWith(root)).sort((one, two) => two.length - one.length)[0]
}

export function workspaceSource(root, specifier, exists = existsSync) {
  const workspace = /^@airdesign\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/.exec(specifier)
  if (workspace === null) return undefined
  const [, name = "", part = "index"] = workspace
  return [`${root}packages/${name}/src/${part}.ts`, `${root}packages/${name}/src/${part}/index.ts`].find(exists)
}

const parts = {
  doom: "packages/doom/src/index.ts",
  doomTesting: "packages/doom/src/testing/index.ts",
  taste: "packages/taste/src/index.ts",
  catalog: "packages/catalog/src/index.ts",
  agent: "packages/agent/src/index.ts",
  open: "packages/live/src/doom-deck-open.ts",
  storage: "packages/live/src/doom-storage.ts",
  remote: "packages/live/src/doom-remote.ts",
  device: "packages/live/src/device.ts",
  fixtures: "packages/live/src/browser-fixtures.ts",
  blocks: "tests/storm/blocks.ts",
  numbers: "tests/storm/numbers-follow.ts",
  deck: "tests/storm/deck.ts",
}

export function loadTrees(named) {
  const real = Object.fromEntries(Object.entries(named).map(([name, root]) => [name, realpathSync(root) + path.sep]))
  const roots = Object.values(real)
  registerHooks({
    resolve(specifier, context, next) {
      const root = ownerOf(roots, context.parentURL)
      const source = root === undefined ? undefined : workspaceSource(root, specifier)
      if (source !== undefined) return { url: pathToFileURL(source).href, shortCircuit: true }
      if (specifier.startsWith(".") && specifier.endsWith(".js") && context.parentURL !== undefined) {
        const near = new URL(specifier.replace(/\.js$/, ".ts"), context.parentURL)
        if (existsSync(fileURLToPath(near))) return { url: near.href, shortCircuit: true }
      }
      return next(specifier, context)
    },
    load(url, context, next) {
      return ownerOf(roots, url) !== undefined && url.endsWith(".ts")
        ? next(url, { ...context, format: "module-typescript" })
        : next(url, context)
    },
  })
  const code = async (root) => {
    const loaded = { root }
    for (const [name, file] of Object.entries(parts)) loaded[name] = await import(pathToFileURL(`${root}${file}`).href)
    return loaded
  }
  return Object.fromEntries(Object.entries(real).map(([name, root]) => [name, code(root)]))
}

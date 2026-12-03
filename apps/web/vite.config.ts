import { existsSync, readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

const root = path.resolve(import.meta.dirname, "../..")
const deckView = path.resolve(import.meta.dirname, "deck-view.html")

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "package-source-maps",
      apply: "build",
      load(id) {
        if (!id.startsWith(`${root}/packages/`) || !id.endsWith(".js") || !existsSync(`${id}.map`)) return
        const map = JSON.parse(readFileSync(`${id}.map`, "utf8")) as { sources: string[] }
        const sourcesContent = map.sources.map((source) => readFileSync(path.resolve(path.dirname(id), source), "utf8"))
        return { code: readFileSync(id, "utf8"), map: JSON.stringify({ ...map, sourcesContent }) }
      },
    },
    {
      name: "deck-view-bundle",
      generateBundle(_options, bundle) {
        const entry = Object.values(bundle).find((chunk) => chunk.type === "chunk" && chunk.facadeModuleId === deckView)
        if (entry === undefined) this.error("Missing deck-view.html entry")

        const files = new Set([entry.fileName])
        for (const file of files) {
          const chunk = bundle[file]
          if (chunk?.type !== "chunk") continue
          for (const imported of chunk.imports) files.add(imported)
          const taste = Object.entries(chunk.modules).find(
            ([id, module]) => id.includes("/packages/taste/") && module.renderedLength > 0,
          )
          if (taste === undefined) continue

          const [target] = taste
          const parents = new Map<string, string | undefined>([[deckView, undefined]])
          for (const [id] of parents) {
            if (id === target) break
            for (const imported of this.getModuleInfo(id)?.importedIds ?? []) {
              if (!parents.has(imported)) parents.set(imported, id)
            }
          }
          const chain = []
          for (let id: string | undefined = target; id !== undefined; id = parents.get(id))
            chain.unshift(path.relative(root, id))
          this.error(`Deck view loads Taste in ${file}: ${chain.join(" -> ")}`)
        }
      },
    },
    {
      name: "font-layout-notices",
      generateBundle(_options, bundle) {
        if (!Object.keys(bundle).some((file) => /^assets\/icu-breaks-.*\.wasm$/.test(file))) return
        const notices = new URL("../../packages/fonts/licenses/", import.meta.url)
        for (const name of readdirSync(notices))
          this.emitFile({
            type: "asset",
            fileName: `assets/font-layout-licenses/${name}`,
            source: readFileSync(new URL(name, notices)),
          })
      },
    },
  ],
  build: {
    sourcemap: true,
    rolldownOptions: {
      input: {
        index: path.resolve(import.meta.dirname, "index.html"),
        "deck-view": deckView,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
})

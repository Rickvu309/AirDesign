import { existsSync, readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"
import { builtCommit, gitIn } from "./build-commit.ts"

const root = path.resolve(import.meta.dirname, "../..")
const deckView = path.resolve(import.meta.dirname, "deck-view.html")
const tasteCatalog = `${root}/packages/taste/dist/src/catalog`
const fontsDist = `${root}/packages/fonts/dist`
const fullFontCatalog = `${fontsDist}/catalog.js`
const fullBlockList = /\/packages\/taste\/dist\/src\/catalog\/(block-list|block-names|by-need\/[^/]+)\.js$/
const blockChunk =
  /\/packages\/taste\/dist\/src\/blocks\/[^/]+\/([^/]+)\/block\.json$|\/packages\/taste\/dist\/src\/blocks\/[^/]+\/([^/]+)\/block\.js$/

const chunkFileNames = ({ facadeModuleId }: { readonly facadeModuleId: string | null }) => {
  const named = blockChunk.exec(facadeModuleId ?? "")
  const block = named?.[1] ?? named?.[2]
  return block === undefined ? "assets/[name]-[hash].js" : `assets/block-${block}-[hash].js`
}

const packageSourceMaps: Plugin = {
  name: "package-source-maps",
  apply: "build",
  load(id) {
    if (!id.startsWith(`${root}/packages/`) || !id.endsWith(".js") || !existsSync(`${id}.map`)) return
    const map = JSON.parse(readFileSync(`${id}.map`, "utf8")) as { sources: string[] }
    const sourcesContent = map.sources.map((source) => readFileSync(path.resolve(path.dirname(id), source), "utf8"))
    return { code: readFileSync(id, "utf8"), map: JSON.stringify({ ...map, sourcesContent }) }
  },
}

const figureOnly: Plugin = {
  name: "figure-only-worker",
  enforce: "pre",
  resolveId(source, importer) {
    if (source !== "./block-loaders.js" || importer?.startsWith(`${tasteCatalog}/`) !== true) return
    return "\0figure-loaders"
  },
  load(id) {
    if (id !== "\0figure-loaders") return
    const figure = JSON.stringify(path.join(tasteCatalog, "../blocks/explain/figure/block.js"))
    return `export const bundledBlocks = {}\nexport const blockLoaders = { explain: { figure: () => import(${figure}) } }\n`
  },
}

const iconDrawing = "?drawing"

const iconDrawings: Plugin = {
  name: "icon-drawings",
  enforce: "pre",
  apply: "build",
  resolveId(source, importer) {
    if (importer?.endsWith("/lucide-react/dist/esm/dynamicIconImports.mjs") !== true || !source.startsWith("./icons/"))
      return
    return `${path.resolve(path.dirname(importer), source)}${iconDrawing}`
  },
  load(id) {
    if (!id.endsWith(iconDrawing)) return
    const icon = readFileSync(id.slice(0, -iconDrawing.length), "utf8")
    const drawing = /^const __iconData = \{$.*?^\};$/ms.exec(icon)?.[0]
    if (drawing === undefined) this.error(`${id} holds no __iconData`)
    return `${drawing}\nexport { __iconData }\n`
  },
}

const onDemand = (): Plugin[] => [
  {
    name: "blocks-on-demand",
    enforce: "pre",
    resolveId(source, importer) {
      if (source !== "./block-names.js" || importer?.startsWith(`${tasteCatalog}/`) !== true) return
      return path.join(tasteCatalog, "block-names-on-demand.js")
    },
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== "chunk") continue
        const full = Object.keys(chunk.modules).find((id) => fullBlockList.test(id))
        if (full !== undefined)
          this.error(`${chunk.fileName} holds ${path.relative(root, full)}: the browser loads blocks on demand`)
      }
    },
  },
  {
    name: "font-catalog-on-demand",
    enforce: "pre",
    resolveId(source, importer) {
      if (source !== "./catalog.js" || importer?.startsWith(`${fontsDist}/`) !== true) return
      return path.join(fontsDist, "catalog-on-demand.js")
    },
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle))
        if (chunk.type === "chunk" && fullFontCatalog in chunk.modules)
          this.error(`${chunk.fileName} holds the full font catalog: the browser loads it on demand`)
    },
  },
]

export default defineConfig(({ command }) => ({
  define: {
    "import.meta.env.VITE_COMMIT": JSON.stringify(command === "build" ? builtCommit(gitIn(root)) : "unknown"),
  },
  plugins: [
    react(),
    tailwindcss(),
    ...onDemand(),
    iconDrawings,
    packageSourceMaps,
    {
      name: "deck-view-bundle",
      applyToEnvironment: ({ name }) => name === "deckView",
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
    {
      name: "film-sound-notices",
      generateBundle(_options, bundle) {
        if (!Object.keys(bundle).some((file) => /^assets\/mediabunny-aac-encoder-.*\.js$/.test(file))) return
        const encoder = new URL("../../packages/film/node_modules/@mediabunny/aac-encoder/", import.meta.url)
        for (const notice of ["LICENSE", "licenses/ffmpeg/COPYING.LGPLv2.1", "licenses/ffmpeg/LICENSE.md"])
          this.emitFile({
            type: "asset",
            fileName: `assets/film-sound-licenses/${notice.replace(/^licenses\//, "").replace("/", "-")}`,
            source: readFileSync(new URL(notice, encoder)),
          })
      },
    },
  ],
  worker: {
    format: "es",
    plugins: () => [figureOnly, ...onDemand(), packageSourceMaps],
    rolldownOptions: { output: { chunkFileNames } },
  },
  build: {
    sourcemap: true,
    rolldownOptions: {
      output: {
        chunkFileNames,
        codeSplitting: {
          groups: [
            {
              name: "axis-ticks",
              test: /\/packages\/taste\/dist\/src\/tree\/(decimal-places|nice-ticks)\.js$/,
              includeDependenciesRecursively: false,
            },
          ],
        },
      },
    },
  },
  ...(command === "build" && {
    environments: {
      client: {
        build: {
          rolldownOptions: {
            input: { index: path.resolve(import.meta.dirname, "index.html") },
            output: {
              codeSplitting: {
                groups: [
                  {
                    name: "skeleton",
                    test: /\/(?:apps\/web\/src\/components\/ui\/(?:skeleton|shadows|airdesign-mark(?:-art)?)|packages\/catalog\/dist\/(?:share-wire|slide-format))\.[jt]sx?$/,
                    includeDependenciesRecursively: false,
                  },
                  {
                    name: "preload-helper",
                    test: /vite\/preload-helper|\/node_modules\/react\/.+\.js$/,
                    includeDependenciesRecursively: false,
                  },
                  {
                    name: "season",
                    test: /\/(?:web\/src\/christmas\/season|web\/src\/motion\/(?:motion|springs)|web\/src\/aira-body\/(?:hands|shape)|catalog\/dist\/(?:src\/)?christmas)\.[jt]s$/,
                    includeDependenciesRecursively: false,
                  },
                  {
                    name: "source",
                    test: /\/packages\/fonts\/dist\/(?:catalog-families|catalog-on-demand|named-face|source|family|twins)\.js(?:on)?$/,
                    includeDependenciesRecursively: false,
                  },
                  {
                    name: "line-ends",
                    test: /\/packages\/doom\/dist\/(?:layout\/(?!group-scale|place-slide|refit-box|path-segments)[\w-]+|model\/(?:deck-of|graphemes|matrix|path-scale))\.js$/,
                    includeDependenciesRecursively: false,
                  },
                  {
                    name: "first-screen",
                    test: /\/apps\/web\/src\/(?:components\/ui\/(?:input|action-pill|copy-icon-swap)|copy\/shortcut-copy|lib\/(?:doom-slice|screen-layout|use-width)|film-read\/[\w-]+|film-watch\/watched-film)\.tsx?$/,
                    priority: -1,
                    includeDependenciesRecursively: true,
                  },
                ],
              },
            },
          },
        },
      },
      deckView: {
        consumer: "client",
        build: {
          emptyOutDir: false,
          copyPublicDir: false,
          rolldownOptions: { input: { "deck-view": deckView } },
        },
      },
    },
    builder: {
      buildApp: async (builder) => {
        await builder.build(builder.environments.client!)
        await builder.build(builder.environments.deckView!)
      },
    },
  }),
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
}))

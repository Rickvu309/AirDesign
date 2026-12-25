import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import type { Page } from "@playwright/test"

const root = process.cwd()
const folder = "film-engine"
const types: Readonly<Record<string, string>> = { ".js": "text/javascript", ".html": "text/html" }

type Vite = { readonly build: (config: object) => Promise<unknown> }

export async function buildFilmPage(): Promise<string> {
  const vitePath = createRequire(path.join(root, "apps/web/package.json")).resolve("vite")
  const { build } = (await import(pathToFileURL(vitePath).href)) as Vite
  const work = await mkdtemp(path.join(tmpdir(), "airdesign-film-"))
  await writeFile(
    path.join(work, "index.html"),
    `<canvas id="film"></canvas><script type="module" src="./page.ts"></script>`,
  )
  await writeFile(
    path.join(work, "page.ts"),
    `import { lengthOf, openFilm } from "@airdesign/film"\nObject.assign(window, { filmEngine: { lengthOf, openFilm } })\n`,
  )
  const out = path.join(work, "out")
  await build({
    root: work,
    base: "./",
    configFile: false,
    logLevel: "error",
    resolve: { alias: { "@airdesign/film": path.join(root, "packages/film/src/index.ts") } },
    worker: { format: "es" },
    build: { outDir: out, target: "es2022", minify: false },
  })
  return out
}

export const dropFilmPage = async (out: string): Promise<void> =>
  rm(path.dirname(out), { recursive: true, force: true })

export async function openFilmPage(page: Page, out: string): Promise<void> {
  await page.route(`**/${folder}/**`, async (route) => {
    const asked = new URL(route.request().url()).pathname.split(`/${folder}/`)[1]
    const file = path.join(out, asked === undefined || asked === "" ? "index.html" : asked)
    await route.fulfill({ body: await readFile(file), contentType: types[path.extname(file)] ?? "text/plain" })
  })
  await page.goto(`/${folder}/`)
  await page.waitForFunction(() => "filmEngine" in window)
}

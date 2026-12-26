import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import type { Page } from "@playwright/test"
import type { Film } from "../../packages/film/src/index.ts"
import { sampleActor, sampleFilm, sampleShot } from "../../packages/film/src/testing/sample-film.ts"

const root = process.cwd()
const folder = "film-engine"
const letters = "letters.ttf"
const types: Readonly<Record<string, string>> = {
  ".js": "text/javascript",
  ".html": "text/html",
  ".wasm": "application/wasm",
}

type Vite = { readonly build: (config: object) => Promise<unknown> }

export async function buildFilmPage(tries = "film-engine-page.ts"): Promise<string> {
  const vitePath = createRequire(path.join(root, "apps/web/package.json")).resolve("vite")
  const { build } = (await import(pathToFileURL(vitePath).href)) as Vite
  const work = await mkdtemp(path.join(tmpdir(), "airdesign-film-"))
  await writeFile(
    path.join(work, "index.html"),
    `<canvas id="film"></canvas><script type="module" src="./page.ts"></script>`,
  )
  const page = path.join(root, "tests/browser", tries)
  await writeFile(path.join(work, "page.ts"), `import ${JSON.stringify(page)}\n`)
  const out = path.join(work, "out")
  await build({
    root: work,
    base: "./",
    configFile: false,
    logLevel: "error",
    worker: { format: "es" },
    resolve: { alias: { "@": path.join(root, "apps/web/src") }, dedupe: ["react", "react-dom"] },
    build: { outDir: out, target: "es2022", minify: false },
  })
  return out
}

export const dropFilmPage = async (out: string): Promise<void> =>
  rm(path.dirname(out), { recursive: true, force: true })

export async function openFilmPage(page: Page, out: string): Promise<void> {
  await page.route(`**/${folder}/**`, async (route) => {
    const asked = new URL(route.request().url()).pathname.split(`/${folder}/`)[1]
    const file =
      asked === letters
        ? path.join(root, "apps/api/fonts/Geist[wght].ttf")
        : path.join(out, asked === undefined || asked === "" ? "index.html" : asked)
    await route.fulfill({ body: await readFile(file), contentType: types[path.extname(file)] ?? "text/plain" })
  })
  await page.goto(`/${folder}/`)
  await page.waitForFunction(() => "filmTries" in window)
}

export const toyShot = (set: string, beats: number, many: number): Film => ({
  ...sampleFilm({ bpm: 120 }),
  shots: [
    sampleShot({
      beats,
      ground: "rgb(250, 200, 30)",
      floor: true,
      actors: [sampleActor({ cast: "toy" })],
      set: { name: set, props: { many } },
    }),
  ],
  material: [{ ...sampleFilm().material[0]!, id: "toy", made: { cut: "toy" } }],
})

import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { expect, type Browser, type Locator, type Page } from "@playwright/test"
import { productCopy } from "../../apps/web/src/copy/product-copy"
import { test } from "./deck-test"

type Capture = { of?: Page | Locator; clip?: object }
type Result = { ok: boolean; value?: string; picture?: string; error?: { meant?: string[]; instead?: string[] } }
type Ctx = {
  page: Page
  kit: { signIn: () => Promise<{ cookie: string }>; capture: (label: string, options?: Capture) => Promise<string> }
  memory: string
  timeout: number
  openTimeout: number
}
type Steps = { ok: true; steps: unknown[] } | { ok: false; message: string }

const bin = join(process.cwd(), ".agents/skills/verify-airdesign/bin")
const load = async <T>(name: string) => (await import(pathToFileURL(join(bin, name)).href)) as T

const origin = "http://drive.test"

const pages: Record<string, string> = {
  "/s/known": `<main data-editor-ready="known"><h1>Q3 review</h1><div data-slide-box style="width:400px;height:225px">Churn fell</div>
    <button>Slide 1 of 2</button><button>Slide 2 of 2</button><label>Title <input value="Q3"></label></main>`,
  "/s/gone": `<div data-not-found="deck"><h1>${productCopy.deckNotFoundTitle}</h1></div>`,
}

async function drive(browser: Browser, dir: string, texts: string[], openTimeout = 20_000) {
  const { designContext } = await load<{ designContext: object }>("browser.mjs")
  const { parseSteps } = await load<{ parseSteps: (texts: string[]) => Steps }>("drive-steps.mjs")
  const { runSteps } = await load<{ runSteps: (ctx: Ctx, steps: unknown[]) => Promise<Result[]> }>("drive-verbs.mjs")
  const context = await browser.newContext({ ...designContext, baseURL: origin })
  await context.route(`${origin}/**`, (route) => {
    const body = pages[new URL(route.request().url()).pathname]
    return body === undefined
      ? route.fulfill({ status: 404, body: "" })
      : route.fulfill({ contentType: "text/html", body })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(1500)
  const captured: { label: string; of: string; clip: object | undefined }[] = []
  const kit: Ctx["kit"] = {
    signIn: () => Promise.resolve({ cookie: "drive-cookie" }),
    capture: async (label, { of = page, clip } = {}) => {
      const stem = join(dir, `${String(captured.length + 1)}-${label}`)
      captured.push({ label, of: of === page ? "page" : "locator", clip })
      await of.screenshot({ path: `${stem}.png`, ...(clip === undefined ? {} : { clip: clip as never }) })
      return stem
    },
  }
  const steps = parseSteps(texts)
  if (!steps.ok) throw new Error(steps.message)
  try {
    const ctx: Ctx = { page, kit, memory: join(dir, "memory.json"), timeout: 1500, openTimeout }
    return { results: await runSteps(ctx, steps.steps), captured }
  } finally {
    await context.close()
  }
}

test("opens a deck, clicks and fills by full name, and shoots through kit.capture", async ({ browser }, info) => {
  const dir = info.outputPath()
  const { results, captured } = await drive(browser, dir, [
    "open known",
    "see Churn fell",
    "click Slide 2 of 2",
    "fill Title with Q4",
    "read textbox Title",
    "shot canvas",
  ])
  expect(results.map((each) => each.ok)).toEqual([true, true, true, true, true, true])
  expect(results[4]?.value).toBe("Q4")
  expect(results[5]?.picture).toBe(join(dir, "1-canvas.png"))
  expect(captured).toEqual([{ label: "canvas", of: "locator", clip: undefined }])
})

test("fails a partial name and names the control that holds it", async ({ browser }, info) => {
  const { results, captured } = await drive(browser, info.outputPath(), ["open known", "see Slide 2"])
  expect(results[1]?.ok).toBe(false)
  expect(results[1]?.error?.meant).toEqual(['button "Slide 2 of 2"'])
  expect(captured.map((each) => each.label)).toEqual(["failed"])
})

test("fails a missing deck on the page it shows, not on the open timeout", async ({ browser }, info) => {
  const started = performance.now()
  const { results } = await drive(browser, info.outputPath(), ["open gone"], 20_000)
  expect(results[0]?.ok).toBe(false)
  expect(results[0]?.error?.instead).toEqual([productCopy.deckNotFoundTitle])
  expect(performance.now() - started).toBeLessThan(10_000)
})

import { mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { designContext, openBrowser } from "./browser.mjs"
import { parseSteps } from "./drive-steps.mjs"
import { runSteps } from "./drive-verbs.mjs"

const origin = "http://drive.test"

const pages = {
  "/s/known": `<main data-editor-ready="known"><h1>Q3 review</h1><div data-slide-box style="width:400px;height:225px">Churn fell</div>
    <button>Slide 1 of 2</button><button>Slide 2 of 2</button><label>Title <input value="Q3"></label></main>`,
  "/s/gone": `<div data-not-found="deck"><h1>Deck not found</h1></div>`,
}

let browser
let dir

beforeAll(async () => {
  browser = await openBrowser()
  dir = mkdtempSync(path.join(os.tmpdir(), "drive-verbs-"))
})

afterAll(async () => {
  await browser?.close()
  rmSync(dir, { recursive: true, force: true })
})

async function drive(texts, openTimeout = 20_000) {
  const context = await browser.newContext({ ...designContext, baseURL: origin })
  await context.route(`${origin}/**`, (route) => {
    const body = pages[new URL(route.request().url()).pathname]
    return body === undefined
      ? route.fulfill({ status: 404, body: "" })
      : route.fulfill({ contentType: "text/html", body })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(1500)
  const captured = []
  const kit = {
    signIn: async () => ({ cookie: "drive-cookie" }),
    capture: async (label, { of = page, clip } = {}) => {
      const stem = path.join(dir, `${String(captured.length + 1)}-${label}`)
      captured.push({ label, of: of === page ? "page" : "locator", clip })
      await of.screenshot({ path: `${stem}.png`, ...(clip === undefined ? {} : { clip }) })
      return stem
    },
  }
  const memory = path.join(dir, `memory-${String(Date.now())}-${String(Math.random()).slice(2)}.json`)
  const steps = parseSteps(texts)
  if (!steps.ok) throw new Error(steps.message)
  try {
    const ctx = { page, kit, memory, timeout: 1500, openTimeout }
    return { results: await runSteps(ctx, steps.steps), captured }
  } finally {
    await context.close()
  }
}

describe("drive verbs in a browser", () => {
  it("opens a deck, clicks and fills by full name, and shoots through kit.capture", async () => {
    const { results, captured } = await drive([
      "open known",
      "see Churn fell",
      "click Slide 2 of 2",
      "fill Title with Q4",
      "read textbox Title",
      "shot canvas",
    ])
    expect(results.map((each) => each.ok)).toEqual([true, true, true, true, true, true])
    expect(results[4].value).toBe("Q4")
    expect(results[5].picture).toBe(path.join(dir, "1-canvas.png"))
    expect(captured).toEqual([{ label: "canvas", of: "locator", clip: undefined }])
  })

  it("fails a partial name and names the control that holds it", async () => {
    const { results, captured } = await drive(["open known", "see Slide 2"])
    expect(results[1].ok).toBe(false)
    expect(results[1].error.meant).toEqual(['button "Slide 2 of 2"'])
    expect(captured.map((each) => each.label)).toEqual(["failed"])
  })

  it("fails a missing deck on the page it shows, not on the open timeout", async () => {
    const started = performance.now()
    const { results } = await drive(["open gone"], 20_000)
    expect(results[0].ok).toBe(false)
    expect(results[0].error.instead).toEqual(["Deck not found"])
    expect(performance.now() - started).toBeLessThan(10_000)
  })
})

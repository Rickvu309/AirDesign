import { randomBytes } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { designContext, settle } from "../bin/browser.mjs"
import { connectOutsideAgent } from "../journeys/aira-panel.mjs"

const spec = () => JSON.parse(readFileSync(process.env.VIEWS_SPEC, "utf8"))

export const viewNames = ["editor", "thumbnail", "grid", "present", "guest", "chat", "server", "pdf", "png", "pptx"]

export const within = (ms, what, work) => {
  let timer
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} timed out after ${String(Math.round(ms / 1000))} s`)), ms)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

export const answered = (answer) => {
  const { ok: _ok, runId: _runId, ...said } = answer ?? { answer: "none" }
  return JSON.stringify(said).slice(0, 400)
}

const styleFile = (style) =>
  path.join(
    process.env.VERIFY_AIRDESIGN_REPO ?? ".",
    "packages/taste/files/procedures/choose-style/styles",
    `${style}.json`,
  )

export function retiredLook(made, style, read = (file) => JSON.parse(readFileSync(file, "utf8"))) {
  if (made?.retired === undefined) return undefined
  const { colors, fonts } = read(styleFile(style))
  return `variables(${JSON.stringify({ colors, fonts })})`
}

const editorReady = (page, deck) => page.locator(`[data-editor-ready="${deck}"]`).waitFor({ timeout: 60_000 })

async function shot(locator, file) {
  await locator.waitFor({ timeout: 30_000 })
  await settle(locator.page())
  await locator.screenshot({ path: file, animations: "disabled" })
  return file
}

export async function openShare(page, tab) {
  await page.locator("[data-present-split] + button").click()
  await page.locator(`[data-share-tab="${tab}"]`).click()
  await page.locator(`[data-share-dialog="${tab}"]`).waitFor()
}

export async function exported(page, format, file, slides = "current") {
  const dialog = page.locator('[data-share-dialog="export"]')
  const send = dialog.locator('button[type="submit"]')
  await openShare(page, "export")
  await dialog.locator(`[data-export-slides="${slides}"]`).click()
  await dialog.locator(`[data-export-format="${format}"]`).click()
  if (format === "pdf") {
    await send.click()
    await page.locator("[data-print-sheet] [data-print-page]").first().waitFor({ timeout: 60_000 })
    await settle(page)
    await page.pdf({ path: file, preferCSSPageSize: true, printBackground: true })
    await page.evaluate(() => dispatchEvent(new Event("afterprint")))
    return file
  }
  const saved = page.waitForEvent("download", { timeout: 120_000 })
  saved.catch(() => undefined)
  await send.click()
  const download = await saved
  const named = `${file}${path.extname(download.suggestedFilename())}`
  await download.saveAs(named)
  await page.keyboard.press("Escape")
  return named
}

export const personTurnsPresentLinkOn = (page, deck) =>
  page.evaluate(
    async (body) => {
      const response = await fetch("/decks/share/present", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
      return { status: response.status, answer: await response.json().catch(() => null) }
    },
    { deck, on: true },
  )

export function guestAddress(origin, { status, answer }) {
  if (typeof answer?.token !== "string")
    throw new Error(
      `the person could not turn the present link on (${String(status)}): ${JSON.stringify(answer).slice(0, 200)}`,
    )
  return new URL(`/p/${encodeURIComponent(answer.token)}`, origin).href
}

export async function newPageFile({ post, doomRoutes }, cookie, format) {
  const deck = `views${randomBytes(6).toString("hex")}`
  const { json } = await post(doomRoutes.create, { deck, product: "page", format }, cookie)
  return json?.ok === true ? { ok: true, deck } : json
}

async function drawOne({ kit, context, cookie, call, raw, style, script, out, limit, pageFile }) {
  const { origin } = kit
  const made = pageFile
    ? await newPageFile(kit, cookie, style)
    : await call("execute", {
        script: `createDeck({ name: ${JSON.stringify(`Views ${style}`)}${style === "default" ? "" : `, style: ${JSON.stringify(style)}`} })`,
      })
  if (made?.ok !== true) return { refused: `${pageFile ? "a page in" : "createDeck"} ${style}: ${answered(made)}` }
  const deck = made.deck ?? made.result?.deck
  const look = retiredLook(made, style)
  if (look !== undefined) {
    const restyled = await call("execute", { deck, script: look })
    if (restyled?.ok !== true)
      return {
        error: `${style} is retired and its colours and fonts were refused: ${answered(restyled)}`,
      }
  }
  const drawn = await call("execute", { deck, script })
  if (drawn?.ok !== true) return { deck, refused: answered(drawn) }
  if (drawn.runId) await call("stop_run", { deck, runId: drawn.runId })
  const read = await call("execute", { deck, script: "get().slides" })
  const slides = read.result
  const slide = slides.includes(drawn.result) ? drawn.result : (drawn.slide ?? slides.at(-1))
  const index = slides.indexOf(slide) + 1
  const views = {}
  const page = await context.newPage()
  const run = async (view, work) => {
    if (pageFile?.absent.includes(view)) return
    const file = path.join(out, `${style}-${view}.png`)
    try {
      views[view] = { file: await within(limit, view, work(file)) }
    } catch (error) {
      views[view] = {
        error: String(error?.message ?? error)
          .split("\n")[0]
          .slice(0, 300),
      }
      if (!page.isClosed()) await page.keyboard.press("Escape").catch(() => undefined)
    }
  }
  const openDeck = async () => {
    if (!page.url().endsWith(`/s/${deck}`)) {
      await page.goto(`/s/${deck}`)
      await editorReady(page, deck)
    }
    if ((await page.locator("[data-editor-grid]").count()) > 0)
      await page.getByRole("button", { name: "Slides view" }).click()
    await page.locator(`[data-slide-entry="${String(index)}"]`).click()
  }
  await run("editor", async (file) => {
    await openDeck()
    return shot(page.locator("[data-slide-box]").first(), file)
  })
  await run("thumbnail", async (file) => {
    await openDeck()
    const entry = page.locator(`[data-slide-entry="${String(index)}"]`)
    return shot(pageFile ? entry.locator("[data-slide-thumb]") : entry, file)
  })
  await run("grid", async (file) => {
    await openDeck()
    await page.getByRole("button", { name: "Grid view" }).click()
    await page.locator("[data-editor-grid]").waitFor()
    const card = page
      .locator("[data-grid-card]")
      .nth(index - 1)
      .locator("[data-slide-thumb]")
    const done = await shot(card, file)
    await page.getByRole("button", { name: "Slides view" }).click()
    return done
  })
  await run("present", async (file) => {
    await openDeck()
    await page.getByRole("button", { name: "Present", exact: true }).click()
    const done = await shot(page.locator("[data-present-show] [data-present-slide]").first(), file)
    await page.keyboard.press("Escape")
    return done
  })
  await run("guest", async (file) => {
    await openDeck()
    const address = guestAddress(origin, await personTurnsPresentLinkOn(page, deck))
    const guest = await context.browser().newPage({ viewport: page.viewportSize(), deviceScaleFactor: 2 })
    try {
      await guest.goto(address)
      await guest.locator("[data-present-show] [data-present-slide]").first().waitFor({ timeout: 60_000 })
      for (let at = 1; at < index; at += 1) await guest.keyboard.press("ArrowRight")
      return await shot(guest.locator("[data-present-show] [data-present-slide]").first(), file)
    } finally {
      await guest.close()
    }
  })
  await run("pdf", async (file) => {
    await openDeck()
    return exported(page, "pdf", file.replace(/\.png$/, ".pdf"))
  })
  await run("png", async (file) => {
    await openDeck()
    return exported(page, "png", file.replace(/\.png$/, "-export"))
  })
  await run("pptx", async (file) => {
    await openDeck()
    return exported(page, "pptx", file.replace(/\.png$/, ""))
  })
  await run("chat", async (file) => {
    await page.goto(`/deck-view.html?deck=${deck}`)
    await page.locator(`[data-deck-view-ready="${deck}"]`).waitFor({ timeout: 60_000 })
    await page.locator(`[data-view-tile="${slide}"]`).click()
    return shot(page.locator(`[data-view-slide="${slide}"]`).first(), file)
  })
  await page.close()
  await run("server", async (file) => {
    let answer
    let image
    for (let tries = 0; tries < 6 && image === undefined; tries += 1) {
      answer = await raw("execute", { deck, script: `screenshot({ target: ${JSON.stringify(slide)} })` })
      image = answer?.content?.find((each) => each.type === "image")
      if (image === undefined && !/open AirDesign tab/.test(JSON.stringify(answer?.structuredContent ?? ""))) break
    }
    if (image === undefined)
      throw new Error(
        `the server painter sent no picture: ${JSON.stringify(answer?.structuredContent ?? answer).slice(0, 300)}`,
      )
    const named = file.replace(/\.png$/, `.${image.mimeType.split("/")[1]}`)
    writeFileSync(named, Buffer.from(image.data, "base64"))
    return named
  })
  return { deck, slide, index, views, ...(look === undefined ? {} : { retired: true }) }
}

async function account(kit) {
  const { cookie } = await kit.signIn()
  const context = await kit.context.browser().newContext({ baseURL: kit.origin, ...designContext })
  await context.addCookies(await kit.context.cookies())
  await context.addInitScript(() => {
    window.print = () => {}
  })
  const raw = await connectOutsideAgent(kit, cookie, "Views agent", (result) => result)
  const call = async (tool, args) => (await raw(tool, args))?.structuredContent
  return { context, cookie, raw, call }
}

export default async function drive(kit) {
  const { script, styles, out, limitSeconds, pageFile } = spec()
  mkdirSync(out, { recursive: true })
  const drawn = {}
  const save = () => writeFileSync(path.join(out, "manifest.json"), `${JSON.stringify({ styles: drawn }, null, 2)}\n`)
  const accounts = []
  for (const style of styles) accounts.push(await account(kit))
  try {
    await Promise.all(
      styles.map(async (style, at) => {
        try {
          drawn[style] = await drawOne({
            kit,
            ...accounts[at],
            style,
            script,
            out,
            limit: limitSeconds * 1000,
            pageFile,
          })
        } catch (error) {
          drawn[style] = {
            error: String(error?.message ?? error)
              .split("\n")[0]
              .slice(0, 300),
          }
        }
        save()
      }),
    )
  } finally {
    for (const { context } of accounts) await context.close()
  }
  save()
}

import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { chromium, expect } from "@playwright/test"
import {
  accountCopy,
  airaCopy,
  editorCopy,
  exportCopy,
  designCopy,
  exportFileCopy,
  homeCopy,
  templateCopy,
} from "../../.agents/skills/verify-airdesign/bin/product-copy.mjs"
import { withoutShow } from "../../.agents/skills/verify-airdesign/journeys/first-show.mjs"
import { keepFailedPage, watch } from "./failed-page.mjs"

const fromApi = createRequire(new URL("../../apps/api/package.json", import.meta.url))
const { Client, StreamableHTTPClientTransport, UnauthorizedError } = fromApi("@modelcontextprotocol/client")
const pdfjs = await import(pathToFileURL(fromApi.resolve("pdfjs-dist/legacy/build/pdf.mjs")).href)

const [origin, out = path.resolve("self-host-walk"), mode = "first"] = process.argv.slice(2)
if (origin === undefined) {
  process.stderr.write("Give the address to walk, such as http://localhost:3000\n")
  process.exit(2)
}
mkdirSync(out, { recursive: true })

const loopback = new Set(["localhost", "127.0.0.1", "[::1]"])
const callback = "http://127.0.0.1:33419/callback"
const timings = []
const outside = []
const seen = {}

let watching
let page

async function step(name, work) {
  const from = performance.now()
  watching?.reset()
  const result = await work().catch((error) => {
    if (error !== null && typeof error === "object") error.walkStep ??= name
    throw error
  })
  const seconds = (performance.now() - from) / 1000
  timings.push({ name, seconds })
  process.stdout.write(`step ${name}: ${seconds.toFixed(1)} s\n`)
  return result
}

function agentProvider() {
  const kept = {}
  return {
    kept,
    get redirectUrl() {
      return callback
    },
    get clientMetadata() {
      return {
        client_name: "Stranger's agent",
        redirect_uris: [callback],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }
    },
    clientInformation: () => kept.client,
    saveClientInformation: (client) => {
      kept.client = client
    },
    tokens: () => kept.tokens,
    saveTokens: (tokens) => {
      kept.tokens = tokens
    },
    redirectToAuthorization: (url) => {
      kept.authorize = url
    },
    saveCodeVerifier: (verifier) => {
      kept.verifier = verifier
    },
    codeVerifier: () => kept.verifier,
    saveDiscoveryState: (state) => {
      kept.discovery = state
    },
    discoveryState: () => kept.discovery,
  }
}

async function connectAgent(page) {
  const provider = agentProvider()
  const mcp = new URL("/mcp", origin)
  const first = new Client({ name: "stranger-agent", version: "1" })
  const refused = await first.connect(new StreamableHTTPClientTransport(mcp, { authProvider: provider })).then(
    () => undefined,
    (error) => error,
  )
  if (!(refused instanceof UnauthorizedError) || provider.kept.authorize === undefined)
    throw new Error(`the MCP server did not ask the agent to sign in: ${String(refused)}`)
  expect(new URL(provider.kept.authorize).origin).toBe(new URL(origin).origin)
  let code
  await page.route(`${callback}**`, (route) => {
    code = new URL(route.request().url()).searchParams
    return route.fulfill({ status: 200, contentType: "text/plain", body: "Connected" })
  })
  await page.goto(provider.kept.authorize.toString())
  await page
    .getByRole("button", { name: /Allow|Approve|Connect/ })
    .first()
    .click()
  await expect.poll(() => code?.get("code") ?? "").not.toBe("")
  const finishing = new StreamableHTTPClientTransport(mcp, { authProvider: provider })
  await finishing.finishAuth(code)
  const agent = new Client({ name: "stranger-agent", version: "1" })
  await agent.connect(new StreamableHTTPClientTransport(mcp, { authProvider: provider }))
  return agent
}

async function savedDeck(page, deck) {
  const answer = await page.request.post(new URL("/doom/open", origin).href, { data: { deck } })
  expect(answer.status()).toBe(200)
  return Object.values((await answer.json()).fold.nodes)
}

async function openContext() {
  const context = await browser.newContext({ baseURL: origin, viewport: { width: 1600, height: 1000 } })
  context.on("request", (request) => {
    const url = new URL(request.url())
    if (url.protocol.startsWith("http") && !loopback.has(url.hostname)) outside.push(url.href)
  })
  await context.route(
    (url) => url.protocol.startsWith("http") && !loopback.has(url.hostname),
    (route) => route.abort(),
  )
  const opened = await context.newPage()
  await opened.addInitScript(() => {
    window.print = () => {}
  })
  await withoutShow(opened)
  watching = watch(opened)
  return opened
}

function appLog() {
  return execFileSync("docker", ["compose", "logs", "--no-color", "--no-log-prefix", "app"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
}

function appSecret() {
  return execFileSync("docker", ["compose", "exec", "-T", "app", "cat", "/data/aira-user-secret"], {
    encoding: "utf8",
  }).trim()
}

async function keepFailure(error) {
  const secrets = []
  const read = (work, fallback) => {
    try {
      return work()
    } catch (problem) {
      return fallback(problem)
    }
  }
  secrets.push(read(appSecret, () => ""))
  const log = read(appLog, (problem) => `(the app's log could not be read: ${String(problem).split("\n")[0]})`)
  const kept = await keepFailedPage({
    page,
    step: error?.walkStep ?? "outside any step",
    error,
    activity: watching?.activity ?? { console: [], requests: [] },
    log,
    secrets,
    dir: path.join(out, "failed-page"),
  })
  process.stdout.write(`kept the failed page: ${kept.headline}\n`)
}

function loggedLink(address) {
  const log = appLog()
  const mail = (log.split(`this mail to ${address} is shown here instead.`).at(-1) ?? "").split("\n")[0] ?? ""
  const link = mail.split(" ").find((line) => line.trim().startsWith(`${origin}/`) && line.includes("?token="))
  if (link === undefined) throw new Error(`the server log holds no sign-in link for ${address}`)
  return link.trim()
}

const vietnamese = "Tiếng Việt: Đường phố Hà Nội rực rỡ"
const agentScripts = {
  first: 'const slide = insert({ kind: "slide" }); insert({ kind: "block", block: "bar", parent: slide }); slide',
  "library-off": `const slide = insert({ kind: "slide" }); insert({ kind: "block", block: "bar", parent: slide }); insert({ parent: slide, kind: "text", text: "${vietnamese}", font: "Lora", box: { x: 160, y: 60, w: 1600, h: 90 } }); slide`,
}

async function firstVisit(page) {
  await step("sign up without mail", async () => {
    await page.goto("/")
    await expect(page).toHaveURL(/\/sign-in\b/)
    await page.getByLabel("Email").fill(email)
    await page.getByRole("button", { name: "Continue with email" }).click()
    await page.getByLabel(accountCopy.name, { exact: true }).fill("Stranger")
    await page.getByRole("button", { name: accountCopy.nameContinue, exact: true }).click()
  })

  deck = await step("make a deck", async () => {
    await page.getByRole("button", { name: homeCopy.newFile, exact: true }).click()
    await page.getByRole("menuitem", { name: homeCopy.kinds.deck, exact: true }).click()
    await page.getByRole("menuitem", { name: homeCopy.autoSize }).click()
    await page.locator("[data-editor-ready]").waitFor()
    const off = page.locator("[data-editor-panel]").getByText(airaCopy.offHere, { exact: false }).first()
    await expect(off).toBeVisible()
    seen.airaOff = (await off.innerText()).trim()
    const editor = new URL(page.url())
    return { editor: `${editor.pathname}${editor.search}`, id: editor.pathname.split("/").filter(Boolean).at(-1) }
  })

  await step("add an icon and save", async () => {
    await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
    await page.getByRole("combobox", { name: editorCopy.actionsSearch }).fill("rocket")
    await page.getByRole("option", { name: "rocket", exact: true }).click()
    await expect(page.locator('[data-save-status="saved"]')).toHaveCount(1)
    await expect
      .poll(async () => (await savedDeck(page, deck.id)).some((node) => node.geometry?.kind === "icon"))
      .toBe(true)
  })

  await step("reload and still have it", async () => {
    await page.reload()
    await page.locator("[data-editor-ready]").waitFor()
    await expect(page.locator("[data-slide-entry]")).toHaveCount(1)
    expect((await savedDeck(page, deck.id)).some((node) => node.geometry?.kind === "icon")).toBe(true)
    await page.screenshot({ path: path.join(out, "after-reload.png") })
  })

  const agent = await step("connect an agent over OAuth", () => connectAgent(page))

  await step("the agent adds a slide with a chart", async () => {
    const answer = await agent.callTool({
      name: "airdesign_execute",
      arguments: {
        deck: deck.id,
        script: agentScripts[mode],
      },
    })
    expect(answer.structuredContent?.ok, JSON.stringify(answer.structuredContent)).toBe(true)
    await agent.close()
    await page.goto(deck.editor)
    await page.locator("[data-editor-ready]").waitFor()
    await expect(page.locator("[data-slide-entry]")).toHaveCount(2)
    const nodes = await savedDeck(page, deck.id)
    writeFileSync(path.join(out, "nodes.json"), JSON.stringify(nodes, null, 1))
    expect(nodes.some((node) => node.origin?.block === "bar")).toBe(true)
    await page.screenshot({ path: path.join(out, "agent-slide.png") })
  })

  await step("export a PDF that opens", async () => {
    await page.getByRole("button", { name: templateCopy.share, exact: true }).click()
    await page.getByRole("tab", { name: templateCopy.exportTab }).click()
    await page.getByRole("dialog").getByRole("button", { name: exportCopy.action }).click()
    await expect(page.locator("[data-print-sheet] [data-print-page]")).toHaveCount(2)
    await expect(
      page.locator("[data-print-sheet] [data-print-page]").first().locator("[data-run]").first(),
      "House's own font, IBM Plex Sans, did not paint: the image does not carry it",
    ).toHaveCSS("font-family", /family%3DIBM%2520Plex%2520Sans%26/)
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true })
    writeFileSync(path.join(out, "deck.pdf"), pdf)
    const loading = pdfjs.getDocument({ data: new Uint8Array(pdf) })
    const opened = await loading.promise
    expect(opened.numPages).toBe(2)
    const first = await (await opened.getPage(1)).getTextContent()
    expect(first.items.length).toBeGreaterThan(0)
    if (mode === "library-off") {
      const second = (await (await opened.getPage(2)).getTextContent()).items.map((item) => item.str).join("")
      expect(second.normalize("NFC"), "the PDF lacks the agent's Vietnamese line").toContain(vietnamese)
      await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
      const notice = page.getByText(exportFileCopy.deck.fontsFailed)
      await expect(notice, "the editor did not say a font of the deck was missing").toBeInViewport()
      await expect
        .poll(() => notice.evaluate(shownOpacity), { message: "the font notice never finished appearing" })
        .toBe(1)
      await page.screenshot({ path: path.join(out, "library-off-notice.png") })
      seen.libraryOff = { pages: opened.numPages, line: vietnamese, notice: (await notice.innerText()).trim() }
    }
    await loading.destroy()
  })
}

function shownOpacity(element) {
  let opacity = 1
  for (let at = element; at !== null; at = at.parentElement) opacity *= Number(getComputedStyle(at).opacity)
  return opacity
}

async function signBackIn(page, name) {
  await step(name, async () => {
    await page.goto(deck.editor)
    await page.getByRole("link", { name: "Sign in" }).click()
    await expect(page).toHaveURL(/\/sign-in\b/)
    await page.getByLabel("Email").fill(email)
    await page.getByRole("button", { name: "Continue with email" }).click()
    await expect(page).toHaveURL(/\/sign-in\/check\?log$/)
    await expect(page.getByText("docker compose logs app")).toBeVisible()
    await page.goto(loggedLink(email))
    await expect(page.getByRole("button", { name: homeCopy.newFile, exact: true })).toBeVisible()
    await page.goto(deck.editor)
    await page.locator("[data-editor-ready]").waitFor()
  })
}

async function askAiraForSlide(page, slides, want) {
  await page.locator("[data-editor-panel]").getByRole("textbox", { name: airaCopy.askAira }).fill("Add a slide.")
  await page.keyboard.press("Enter")
  await expect(
    slides,
    "Aira did not add a slide: stand-in.log shows what reached the stand-in for Anthropic",
  ).toHaveCount(want, { timeout: 60_000 })
  await expect(page.locator('[data-save-status="saved"]')).toHaveCount(1)
  await expect
    .poll(async () => (await savedDeck(page, deck.id)).filter((node) => node.type === "slide").length, {
      timeout: 30_000,
    })
    .toBe(want)
}

async function airaUsage(page) {
  const answer = await page.request.post(new URL("/aira/usage", origin).href, { data: {} })
  expect(answer.status()).toBe(200)
  return await answer.json()
}

const hostedNewcomerShare = 50

async function airaAddsSlide(page) {
  await signBackIn(page, "sign in again with Aira on")
  const slides = page.locator("[data-slide-entry]")
  const before = await slides.count()
  await step("ask Aira for a slide and see it appear", async () => {
    await askAiraForSlide(page, slides, before + 1)
    await page.screenshot({ path: path.join(out, "aira-slide.png") })
  })
  const spent = await step("spend past the hosted service's share for new accounts and still be answered", async () => {
    const first = await airaUsage(page)
    expect(first.usage.used, "the stand-in's spend did not reach the account's week").toBeGreaterThan(
      hostedNewcomerShare,
    )
    await askAiraForSlide(page, slides, before + 2)
    const after = await airaUsage(page)
    expect(after.usage.allowed, "an allowance applies on a self-host").toBeNull()
    expect(after.countryCheck, "the country check is on on a self-host").toBe(false)
    return { first: first.usage.used, after: after.usage.used }
  })
  seen.airaSlides = { before, after: await slides.count() }
  seen.airaSpent = spent
}

const browser = await chromium.launch()
const earlier = mode !== "first" ? JSON.parse(readFileSync(path.join(out, "walk.json"), "utf8")) : undefined
const email = earlier?.email ?? `stranger${Date.now().toString(36)}@example.com`
let deck = earlier?.deck
try {
  page = await openContext()
  if (earlier === undefined || mode === "library-off") await firstVisit(page)
  else if (mode === "aira") await airaAddsSlide(page)
  else {
    await signBackIn(page, "sign back in after a restart and find the deck")
    await expect(page.locator("[data-slide-entry]")).toHaveCount(2)
  }
  expect(outside, "the browser asked a host other than this machine").toEqual([])
} catch (error) {
  if (page !== undefined)
    await keepFailure(error).catch((problem) =>
      process.stdout.write(`could not keep the failed page: ${String(problem)}\n`),
    )
  throw error
} finally {
  await browser.close()
  const record = {
    ...earlier,
    origin,
    email,
    deck,
    timings: [...(earlier?.timings ?? []), ...timings],
    outside: [...(earlier?.outside ?? []), ...outside],
    ...seen,
  }
  writeFileSync(path.join(out, "walk.json"), `${JSON.stringify(record, null, 2)}\n`)
}

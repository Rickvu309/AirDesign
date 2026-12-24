import { once } from "node:events"
import { writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { createRequire } from "node:module"
import path from "node:path"
import { expect } from "@playwright/test"
import { chatHostPage, strictPolicy } from "../bin/chat-host.mjs"
import { fakeOrigins } from "../bin/site.mjs"
import { pickBar, verifyChatDeckNavigation } from "../bin/verify-chat-deck-navigation.mjs"
import { verifyImageHost } from "../bin/verify-images.mjs"
import { outsideAgentToken } from "./aira-panel.mjs"
import { followEditedSlide } from "./parts/follow-edited-slide.mjs"
import { outdatedView } from "./parts/outdated-view.mjs"
import { selectionRead } from "./parts/selection-read.mjs"
import { streamedInput } from "./parts/streamed-input.mjs"

const { deckViewCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/deck-view-copy.ts")

const appsHtml = "text/html;profile=mcp-app"
const picture = { x: 1000, y: 240, w: 800, h: 533 }
const bar = { x: 120, y: 640, w: 640, h: 120 }

const slideScript = (slide) => `
insert({ parent: ${JSON.stringify(slide)}, kind: "text", textStyle: "title", text: "Hiking trips grew 40% this year", box: { x: 120, y: 240, w: 760, h: 300 } })
insert({ parent: ${JSON.stringify(slide)}, kind: "picture", name: "Mountains", fill: { image: "https://${verifyImageHost}/picture.png" }, box: ${JSON.stringify(picture)} })
const growth = insert({ parent: ${JSON.stringify(slide)}, kind: "shape", shape: "rect", name: "Growth", fill: "accent1", box: ${JSON.stringify(bar)} })
growth`

function mcpCaller(origin, token) {
  return async (method, params, signal) => {
    const response = await fetch(`${origin}/mcp`, {
      method: "POST",
      signal,
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    })
    const text = await response.text()
    const line = text.startsWith("{")
      ? text
      : text
          .split("\n")
          .find((each) => each.startsWith("data: "))
          ?.slice(6)
    if (line === undefined) throw new Error(`/mcp answered ${String(response.status)} to ${method}: ${text}`)
    return JSON.parse(line)
  }
}

async function listen(server) {
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  return server.address().port
}

async function body(request) {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  return JSON.parse(Buffer.concat(chunks).toString("utf8"))
}

async function colorAt(page, jpeg, at) {
  return page.evaluate(
    async ({ data, at }) => {
      const image = new Image()
      image.src = `data:image/jpeg;base64,${data}`
      await image.decode()
      const canvas = document.createElement("canvas")
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext("2d")
      context.drawImage(image, 0, 0)
      const [r, g, b] = context.getImageData(
        Math.round(at.x * image.naturalWidth),
        Math.round(at.y * image.naturalHeight),
        1,
        1,
      ).data
      return { r, g, b }
    },
    { data: jpeg, at },
  )
}

const pictureAt = (x, y) => ({ x: (picture.x + picture.w * x) / 1920, y: (picture.y + picture.h * y) / 1080 })

const evalProbe = (violation) => violation.directive === "script-src" && violation.blocked === "eval"

export default async function drive(kit) {
  const { signIn, page, context, capture, note, origin } = kit
  const { cookie } = await signIn()
  const chat = mcpCaller(origin, await outsideAgentToken(kit, cookie, "Chat host"))
  const agent = mcpCaller(origin, await outsideAgentToken(kit, cookie, "Script agent"))
  await context.clearCookies()
  const execute = async (call, args) => {
    const answer = await call("tools/call", { name: "airdesign_execute", arguments: args })
    expect(answer.result?.structuredContent, JSON.stringify(answer)).toMatchObject({ ok: true })
    return answer.result
  }

  const protocolVersion = "2025-11-25"
  const extension = "io.modelcontextprotocol/ui"
  const initialized = await chat("initialize", {
    protocolVersion,
    capabilities: { extensions: { [extension]: { mimeTypes: [appsHtml] } } },
    clientInfo: { name: "chat-host", version: "1.0.0" },
  })
  expect(initialized.result, JSON.stringify(initialized)).toMatchObject({
    protocolVersion,
    capabilities: { extensions: { [extension]: { mimeTypes: [appsHtml] } } },
  })
  const listed = await chat("tools/list", {})
  const shows = listed.result?.tools.filter(({ _meta }) => _meta?.ui !== undefined && _meta.ui.visibility === undefined)
  expect(
    shows.map(({ name }) => name),
    "Only Finish run may advertise the deck view, so a chat draws one card for a run",
  ).toEqual(["airdesign_stop_run"])
  const uri = shows[0]._meta.ui.resourceUri
  expect(uri, "Finish run must advertise the deck view in tools/list").toMatch(/^ui:\/\//)
  const read = await chat("resources/read", { uri })
  const [resource] = read.result?.contents ?? []
  expect(resource, JSON.stringify(read.error)).toMatchObject({ uri, mimeType: appsHtml })
  const ours = (text) => text.replaceAll(fakeOrigins.app, origin)
  const shell = ours(resource.text)
  const csp = resource._meta.ui.csp
  const policy = strictPolicy({
    connectDomains: csp.connectDomains.map(ours),
    resourceDomains: csp.resourceDomains.map(ours),
  })

  const created = await execute(chat, { script: 'createDeck({ name: "Trips 2026" })' })
  const { deck } = created.structuredContent
  const [opening] = (await execute(chat, { deck, script: "get().slides" })).structuredContent.result
  const named = await execute(chat, {
    deck,
    script: `update({ target: ${JSON.stringify(opening)}, name: "Opening" })`,
  })
  const finishArgs = { deck, runId: named.structuredContent.runId }
  const finished = await chat("tools/call", { name: "airdesign_stop_run", arguments: finishArgs })
  expect(finished.result?.structuredContent, JSON.stringify(finished)).toMatchObject({ ok: true, deck })
  const shown = { arguments: finishArgs, result: finished.result }

  const sandbox = createServer((request, response) => {
    if (request.url !== "/view") return void response.writeHead(404).end()
    response
      .writeHead(200, { "content-type": "text/html; charset=utf-8", "content-security-policy": policy })
      .end(shell)
  })
  const sandboxOrigin = `http://localhost:${String(await listen(sandbox))}`
  const viewCalls = []
  const relayed = []
  const retryAttempts = []
  let formatRaise = 0
  const closing = new AbortController()
  const host = createServer(async (request, response) => {
    if (request.method === "POST" && request.url === "/tools-call") {
      const params = await body(request)
      viewCalls.push(params.name)
      if (params.name === "airdesign_view_since" && retryAttempts.length < 4) {
        retryAttempts.push(Date.now())
        if (retryAttempts.length < 4)
          return void response.writeHead(200, { "content-type": "application/json" }).end(
            JSON.stringify({
              jsonrpc: "2.0",
              result: { content: [], structuredContent: { ok: false, refusal: "server" }, isError: true },
            }),
          )
      }
      const relay = { name: params.name, rev: params.arguments.rev, endedByHost: false }
      relayed.push(relay)
      const ended = new AbortController()
      response.on("close", () => {
        if (response.writableFinished) return
        relay.endedByHost = Date.now()
        ended.abort()
      })
      const answer = await chat("tools/call", params, AbortSignal.any([closing.signal, ended.signal])).catch(
        (error) => ({ jsonrpc: "2.0", error: { code: -32603, message: String(error) } }),
      )
      if (ended.signal.aborted) return
      relay.answered = Date.now()
      const content = answer.result?.structuredContent
      if (typeof content?.format === "number") content.format += formatRaise
      return void response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(answer))
    }
    if (request.url !== "/") return void response.writeHead(404).end()
    response
      .writeHead(200, { "content-type": "text/html; charset=utf-8" })
      .end(chatHostPage(`${sandboxOrigin}/view`, shown))
  })
  const hostOrigin = `http://127.0.0.1:${String(await listen(host))}`
  const sinceHeld = () =>
    relayed.some((relay) => relay.name === "airdesign_view_since" && relay.answered === undefined && !relay.endedByHost)
  let lastState
  const openDeckOf = async (call) => {
    lastState = await call("tools/call", { name: "airdesign_get_app_state", arguments: {} })
    expect(lastState.result.structuredContent).toHaveProperty("openDeck")
    return lastState.result.structuredContent.openDeck?.deck ?? null
  }
  const untilViewHolds = async (call) => {
    await expect.poll(sinceHeld, { timeout: 30_000, message: "a view holds a wait for edits on the server" }).toBe(true)
    await expect
      .poll(() => openDeckOf(call), { timeout: 30_000, message: "the server names the deck its held view shows" })
      .toBe(deck)
    return lastState
  }
  const seenBy = (name) => page.evaluate((name) => window.host[name], name)
  const tell = (name, method, params) =>
    page.evaluate(({ name, method, params }) => window.tell(name, method, params), { name, method, params })
  const ask = (name, method, params) =>
    page.evaluate(({ name, method, params }) => window.ask(name, method, params), { name, method, params })

  const consoled = []
  const faults = []
  let probes = 0
  let faulted
  const fault = new Promise((_, reject) => {
    faulted = reject
  })
  fault.catch(() => undefined)
  const heard = (line) => {
    consoled.push(line)
    const violation = /^error: CSP violation (\{.*\})$/.exec(line)?.[1]
    if (violation !== undefined && evalProbe(JSON.parse(violation))) return void (probes += 1)
    if (!/^(error|pageerror)|Content Security Policy|CSP violation|Refused|CORS|Access-Control/i.test(line)) return
    faults.push(line)
    faulted(new Error(`The chat view logged a fault: ${line}`))
  }
  page.on("console", (message) => heard(`${message.type()}: ${message.text()}`))
  page.on("pageerror", (error) => heard(`pageerror: ${error.message}`))
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) =>
      console.error(
        `CSP violation ${JSON.stringify({ directive: event.effectiveDirective, blocked: event.blockedURI, source: event.sourceFile })}`,
      ),
    )
  })
  const unfaulted = (step) => Promise.race([step, fault])

  let out
  try {
    await page.setViewportSize({ width: 800, height: 900 })
    await page.goto(`${hostOrigin}/`)
    const view = page.frameLocator("#view")
    await unfaulted(expect(view.locator(`[data-deck-view-ready="${deck}"]`)).toBeVisible({ timeout: 30_000 }))
    out = path.dirname(await capture("chat-view-new-deck"))
    expect((await seenBy("view")).init.appCapabilities).toEqual({ availableDisplayModes: ["inline", "fullscreen"] })
    note(
      `A chat host at ${hostOrigin} framed the shell from resources/read, served by ${sandboxOrigin} under ${policy}; the view offered inline and fullscreen, and the finished run showed the new deck ${deck}.`,
    )

    await expect.poll(() => retryAttempts.length, { timeout: 20_000 }).toBe(4)
    const retryGaps = retryAttempts.slice(1).map((time, index) => time - retryAttempts[index])
    for (const [index, minimum] of [2_000, 4_000, 8_000].entries())
      expect(retryGaps[index]).toBeGreaterThanOrEqual(minimum)
    note(`Three injected MCP tool errors backed off before recovery, with gaps of ${retryGaps.join(", ")} ms.`)

    const slide = await view.locator("[data-view-slide]").getAttribute("data-view-slide")
    const built = await execute(agent, { deck, script: slideScript(slide) })
    const growth = built.structuredContent.result
    const painted = view.locator(`[data-view-slide="${slide}"]`)
    await unfaulted(
      expect
        .poll(
          () =>
            painted
              .locator("*")
              .evaluateAll(
                (all) =>
                  all.filter((each) => getComputedStyle(each).backgroundImage.startsWith('url("data:image/')).length,
              ),
          { timeout: 30_000, message: "the view paints the picture from a data: URL" },
        )
        .toBe(1),
    )
    await unfaulted(expect(painted).not.toHaveAttribute("data-fonts-pending", { timeout: 30_000 }))
    expect(viewCalls).toContain("airdesign_view_media")
    await capture("chat-view-built")
    note(
      `An outside agent built slide ${slide} with a picture from ${verifyImageHost}; the open view followed, read the picture with airdesign_view_media and painted it from a data: URL.`,
    )

    await untilViewHolds(agent)
    const shot = await execute(agent, { deck, script: `screenshot({ target: ${JSON.stringify(slide)} })` })
    expect(shot.structuredContent.screenshots).toEqual([slide])
    const images = shot.content.filter((block) => block.type === "image")
    expect(images).toHaveLength(1)
    expect(viewCalls).toContain("airdesign_view_screenshots")
    writeFileSync(path.join(out, "screenshot-the-agent-received.jpg"), Buffer.from(images[0].data, "base64"))
    const sky = await colorAt(page, images[0].data, pictureAt(0.1, 0.1))
    const sun = await colorAt(page, images[0].data, pictureAt(0.75, 0.28))
    expect(sky.b, `sky ${JSON.stringify(sky)}`).toBeGreaterThan(150)
    expect(sky.r, `sky ${JSON.stringify(sky)}`).toBeLessThan(80)
    expect(sun.r, `sun ${JSON.stringify(sun)}`).toBeGreaterThan(200)
    expect(sun.b, `sun ${JSON.stringify(sun)}`).toBeLessThan(80)
    note(
      `The agent's screenshot() was answered by the chat view with one ${String(Math.round((images[0].data.length * 3) / 4 / 1024))} KB JPEG of the slide; its picture's sky reads rgb(${String(sky.r)},${String(sky.g)},${String(sky.b)}) and sun rgb(${String(sun.r)},${String(sun.g)},${String(sun.b)}).`,
    )

    const selection = await selectionRead({ page, view, deck, slide, layer: growth, relayed, note, agent })
    await pickBar(painted, bar)
    await expect
      .poll(async () => (await seenBy("view")).contexts)
      .toEqual([
        {
          content: [
            {
              type: "text",
              text: `In the AirDesign deck view the person is on slide 1 (${slide}) of deck ${deck} and has selected layer ${growth}.`,
            },
          ],
          structuredContent: { deck, slide, slideNumber: 1, selected: [growth] },
        },
      ])
    await expect(view.locator("[data-view-selection]")).toContainText("Growth")
    await capture("chat-view-selected")
    note(`A click on the Growth bar selected layer ${growth} and sent ui/update-model-context with it.`)
    await selection.chosen()

    await verifyChatDeckNavigation({
      page,
      view,
      painted,
      slide,
      bar,
      captures: {
        narrow: () => capture("chat-view-narrow"),
        light: () => capture("chat-view-light"),
        dark: () => capture("chat-view-dark"),
        fullscreen: () => capture("chat-view-fullscreen"),
        fullscreenSlide: () => capture("chat-view-fullscreen-slide"),
      },
      note,
      seenBy,
      tell,
      edit: (script) => execute(agent, { deck, script }),
    })
    await selection.cleared()
    await view.getByRole("link", { name: deckViewCopy.openInAirDesign }).click()
    await expect.poll(async () => (await seenBy("view")).opened).toEqual([`${origin}/s/${deck}`])
    const sizes = (await seenBy("view")).sizes
    expect(sizes.at(-1)?.height).toBeGreaterThan(0)
    note(
      `Open in AirDesign sent ui/open-link with ${origin}/s/${deck}; the view sized its frame ${String(sizes.length)} times, last to ${String(sizes.at(-1).height)} px.`,
    )

    await page.setViewportSize({ width: 1520, height: 900 })
    await view.getByRole("button", { name: deckViewCopy.fullscreen, exact: true }).click()
    await expect(view.locator('[data-deck-view-look="grid"]')).toBeVisible()
    await followEditedSlide({
      kit,
      deck,
      first: slide,
      cookie,
      view,
      execute: (args) => execute(agent, args),
      tell,
      ask,
      unfaulted,
    })

    const state = await untilViewHolds(chat)
    await page.evaluate(() => window.frameView("listed", { streams: true }))
    await expect.poll(async () => (await seenBy("listed"))?.heard).toContain("ui/notifications/initialized")
    await tell("listed", "ui/notifications/tool-result", state.result)
    const listedView = page.frameLocator("#listed")
    await unfaulted(expect(listedView.locator(`[data-deck-view-ready="${deck}"]`)).toBeVisible())
    await ask("listed", "ui/resource-teardown", {})
    await page.locator("#listed").evaluate((frame) => frame.remove())
    note("List decks returned the open deck and its advertised view rendered it.")

    await page.evaluate(() => window.frameView("plain", { takesContext: false, modes: ["inline"] }))
    const plain = page.frameLocator("#plain")
    const plainSlide = plain.locator(`[data-view-slide="${slide}"]`)
    await unfaulted(expect(plainSlide).toBeVisible({ timeout: 30_000 }))
    await pickBar(plainSlide, bar)
    await expect(plain.getByRole("button", { name: deckViewCopy.fullscreen })).toHaveCount(0)
    await plain.getByRole("link", { name: deckViewCopy.openInAirDesign }).click()
    await expect.poll(async () => (await seenBy("plain")).opened).toEqual([`${origin}/s/${deck}`])
    await expect(plain.locator("[data-view-selected]")).toHaveCount(0)
    expect((await seenBy("plain")).heard).not.toContain("ui/update-model-context")
    note("In a chat without updateModelContext the same click selected nothing and sent no ui/update-model-context.")

    await streamedInput({ page, deck, seenBy, tell, ask, unfaulted, capture, note })

    await untilViewHolds(agent)
    const tornDown = Date.now()
    const holding = []
    for (const name of ["view", "plain", "streamed", "cancelled"]) {
      const closed = await page.evaluate((name) => window.tearDown(name), name)
      expect(closed.result).toEqual({})
      expect(closed.heard).toEqual([...closed.pending.map(() => "notifications/cancelled"), `answer ${closed.id}`])
      expect(closed.cancelled.toSorted()).toEqual(closed.pending.toSorted())
      holding.push(...closed.pending)
      if (name !== "view") await page.evaluate((name) => document.getElementById(name).remove(), name)
    }
    expect(holding.length).toBeGreaterThanOrEqual(3)
    const endedSince = () => relayed.filter((relay) => relay.name === "airdesign_view_since" && relay.endedByHost)
    await expect.poll(() => endedSince().length).toBeGreaterThanOrEqual(3)
    writeFileSync(path.join(out, "probe-relayed.json"), JSON.stringify({ tornDown, relayed }, null, 2))
    await expect.poll(() => openDeckOf(agent), { timeout: 2_000 }).toBeNull()
    note(
      `Every view cancelled its held calls before acknowledging teardown. The host ended ${String(endedSince().length)} waits to /mcp and the server cleared the open deck within two seconds.`,
    )

    await outdatedView({
      page,
      deck,
      slide,
      origin,
      deploy: () => {
        formatRaise = 1
      },
      edit: (script) => execute(agent, { deck, script }),
      seenBy,
      unfaulted,
      capture,
      note,
    })

    expect(faults).toEqual([])
    note(
      `No CSP violation, refusal, CORS line or error while the views loaded, painted, answered, linked and closed; set aside ${String(probes)} eval probe(s) the code caught.`,
    )
  } finally {
    closing.abort()
    if (out !== undefined) writeFileSync(path.join(out, "console.log"), consoled.join("\n"))
    sandbox.closeAllConnections()
    sandbox.close()
    host.closeAllConnections()
    host.close()
  }
}

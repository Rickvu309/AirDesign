import { expect } from "@playwright/test"
import { airaCopy } from "../bin/product-copy.mjs"

const brief = { audience: "Board", answer: "Invest in retention", style: "Quiet" }
const rows = [
  "Renewals drove growth",
  "Onboarding is the next lever",
  "Enterprise accounts led the way",
  "The outlook depends on adoption",
  "Give the work a clear owner",
].map((title, index) => ({ key: `s${String(index + 1)}`, job: "Board update", title }))
const firstTitle = rows[0].title
const noteText = "Keep the Q3 renewal figure"

function tool(id, name, input) {
  return { name: "plan-call.sse", fill: { id, tool: name, input: JSON.stringify(JSON.stringify(input)).slice(1, -1) } }
}

function check(index, slide) {
  return tool(`check-${index}`, "plan", { check: rows[index].key, slide })
}

function text(slide, content, y = 100) {
  return `insert({ kind: "text", parent: ${slide}, text: ${JSON.stringify(content)}, box: { x: 100, y: ${y}, w: 1200, h: 100 } })`
}

async function pauseRequest(page, path, at) {
  const reached = Promise.withResolvers()
  const waiting = Promise.withResolvers()
  const matches = (url) => url.pathname === path
  let seen = 0
  const handler = async (route) => {
    if (++seen !== at) return route.fallback()
    reached.resolve(route.request())
    if (await waiting.promise) await route.fallback()
    else await route.abort().catch(() => undefined)
  }
  await page.route(matches, handler)
  return {
    request: reached.promise,
    async release(send = true) {
      await page.unroute(matches, handler)
      waiting.resolve(send)
    },
  }
}

async function observeNotices(page) {
  await page.addInitScript(
    ({ finished }) => {
      let hidden = false
      Object.defineProperties(document, { hidden: { get: () => hidden } })
      document.addEventListener("aira-test-visibility", (event) => {
        hidden = event.detail
        document.dispatchEvent(new Event("visibilitychange"))
      })
      window.Notification = class {
        static permission = location.pathname.startsWith("/screens/") ? "denied" : "default"
        static async requestPermission() {
          document.documentElement.dataset.permissionRequested = "yes"
          return "default"
        }
        constructor(title) {
          if (title === finished) document.documentElement.dataset.notificationReceived = title
        }
      }
    },
    { finished: airaCopy.finished },
  )
}

async function driveCheckpoint(kit, point) {
  const { page, signIn, post, doomRoutes, airaRoutes, mcpRoutes, aira, capture, note } = kit
  const { cookie } = await signIn()
  await page.goto("/s")
  await page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(page.url()).pathname.slice("/s/".length)
  const savedNodes = async () => Object.values((await post(doomRoutes.open, { deck }, cookie)).json.fold.nodes)
  const first = (await savedNodes()).find((node) => node.type === "slide").id
  const panel = page.locator("[data-editor-panel]")
  const log = panel.getByRole("log")
  const dock = panel.locator("[data-aira-plan]")
  const outline = panel.locator("[data-aira-plan-rows]")
  const notify = dock.getByRole("button", { name: airaCopy.notifyWhenDone })
  const composer = panel.getByRole("textbox", { name: airaCopy.askAira })
  const asked = "Build the five-slide board update"
  const planned = tool("plan", "plan", { brief, rows })
  const built = tool("draft", "execute", {
    deck,
    script: [
      text(JSON.stringify(first), firstTitle),
      'const draft = insert({ kind: "slide" })',
      text("draft", noteText),
      "draft",
    ].join("\n"),
  })
  const checking = point === "checks"
  const drafted = point !== "planning"
  const pause = await pauseRequest(
    page,
    checking ? mcpRoutes.mcp.path : airaRoutes.turn.path,
    drafted ? (checking ? 2 : 4) : 2,
  )
  aira([planned, built, check(0, first)])
  await composer.fill(asked)
  await composer.press("Enter")
  await pause.request
  await expect(outline.getByRole("listitem")).toHaveCount(5)
  if (checking) await expect(outline.locator('[data-plan-state="checking"]')).toHaveCount(1)
  if (point === "mid-slide") await expect(outline.locator('[data-plan-state="done"]')).toHaveCount(1)
  if (point === "planning") {
    await expect(notify).toBeVisible()
    await capture("notify-offer")
    await notify.click()
    await expect(page.locator("html")).toHaveAttribute("data-permission-requested", "yes")
    await expect(notify).toHaveCount(0)
  }
  const before = await savedNodes()
  const draft = before.find((node) => node.text?.chars === noteText)
  if (drafted) expect(draft).toBeDefined()
  await page.reload()
  await pause.release(false)
  await page.locator("[data-editor-ready]").waitFor()
  const resume = log.getByRole("button", { name: airaCopy.continueBuilding })
  await expect(resume).toBeVisible()
  const left = point === "mid-slide" ? 4 : 5
  await expect(log.getByText(airaCopy.rowsLeft(left, rows.length), { exact: true })).toBeVisible()
  await expect(panel.getByRole("button", { name: "Stop" })).toHaveCount(0)
  await expect(log.getByText(asked, { exact: true })).toHaveCount(1)
  if (point === "planning") await capture("resume-planning")
  else await capture(`resume-${point}`)

  const edits = rows.flatMap((row, index) => {
    if (index === 0) return drafted ? [] : [text(JSON.stringify(first), firstTitle)]
    if (index === 1 && draft !== undefined) return [text(JSON.stringify(draft.parent.id), row.title, 250)]
    return [`const s${index} = insert({ kind: "slide" })`, text(`s${index}`, row.title)]
  })
  aira([
    tool("inspect", "execute", { deck, script: "get()" }),
    tool("finish-slides", "execute", { deck, script: `${edits.join("\n")}\nget()` }),
  ])
  const resumeTurn = await pauseRequest(page, airaRoutes.turn.path, 1)
  await resume.click()
  const continuation = (await resumeTurn.request).postDataJSON()
  expect(JSON.stringify(continuation.messages)).toContain("Inspect the saved deck before making changes")
  expect(continuation.runContext.progress).toContain(`Current row: "${point === "mid-slide" ? "s2" : "s1"}"`)
  if (point === "mid-slide") expect(continuation.runContext.progress).toContain(JSON.stringify(["s1", "+", first]))
  if (point === "planning") await expect(notify).toHaveCount(0)
  const nextCheck = await pauseRequest(page, airaRoutes.turn.path, 2)
  await resumeTurn.release()
  await nextCheck.request
  const titles = await savedNodes()
  const slides = rows.map((row) => {
    const found = titles.filter((node) => node.text?.chars === row.title)
    expect(found).toHaveLength(1)
    return found[0].parent.id
  })
  expect(new Set(slides).size).toBe(rows.length)
  expect(titles.filter((node) => node.type === "slide")).toHaveLength(rows.length)
  const visibleTitle = await page.title()
  await page.evaluate((granted) => {
    if (granted) Notification.permission = "granted"
    document.dispatchEvent(new CustomEvent("aira-test-visibility", { detail: true }))
  }, point === "mid-slide")
  aira([
    ...slides.flatMap((slide, index) => (index === 0 && left === 4 ? [] : [check(index, slide)])),
    { name: "turn.sse" },
    { name: "scripted-text.sse", fill: { text: JSON.stringify("{}") } },
  ])
  await nextCheck.release()
  await expect(outline.locator('[data-plan-state="done"]')).toHaveCount(rows.length, { timeout: 20_000 })
  await expect(dock).toHaveCount(0, { timeout: 20_000 })
  await expect(page).toHaveTitle(airaCopy.finishedTab(visibleTitle))
  if (point === "mid-slide") {
    await expect(page.locator("html")).toHaveAttribute("data-notification-received", airaCopy.finished)
  } else {
    await expect(page.locator("[data-notification-received]")).toHaveCount(0)
  }
  await page.evaluate(() => document.dispatchEvent(new CustomEvent("aira-test-visibility", { detail: false })))
  await expect(page).toHaveTitle(visibleTitle)
  await expect(log.getByText(asked, { exact: true })).toHaveCount(1)

  const after = await savedNodes()
  expect(
    after
      .filter((node) => node.type === "slide")
      .map((node) => node.id)
      .sort(),
  ).toEqual([...slides].sort())
  if (draft !== undefined) expect(after.find((node) => node.id === draft.id)?.text.chars).toBe(noteText)
  await capture(`finished-${point}`)
  note(
    `${point}: resumed the same exchange with ${left} of ${rows.length} left, checked all ${rows.length} rows, kept existing edits and found exactly ${rows.length} distinct slides. The hidden title reset on return${point === "mid-slide" ? ", and the granted notification fired" : ""}.`,
  )
}

export default async function drive(kit) {
  await observeNotices(kit.page)
  for (const point of ["planning", "mid-slide", "checks"]) await driveCheckpoint(kit, point)
  await kit.page.goto("/screens/s42-05-editor-agent-continue-building")
  await expect(kit.page.getByRole("button", { name: airaCopy.continueBuilding })).toBeVisible()
  await kit.page.goto("/screens/s42-06-editor-agent-notify-when-done")
  await expect(kit.page.getByRole("button", { name: airaCopy.notifyWhenDone })).toBeVisible()
}

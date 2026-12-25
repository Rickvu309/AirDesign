import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { settle } from "./browser.mjs"
import { ariaNames, clickable, describeControl, fullNames, nearest, regions } from "./drive-steps.mjs"
import { connectOutsideAgent } from "../journeys/aira-panel.mjs"
import { readDoom } from "../look/doom-deck.mjs"

const proofAccount = "drive@example.com"

class Miss extends Error {
  constructor(looked, instead, meant = []) {
    super(`looked for ${looked}`)
    this.looked = looked
    this.instead = instead
    this.meant = meant
  }
}

const control = (page, { role, name }) => {
  if (role !== undefined) return page.getByRole(role, { name, exact: true })
  return [
    ...clickable.map((each) => page.getByRole(each, { name, exact: true })),
    page.getByText(name, { exact: true }),
  ]
    .reduce((all, each) => all.or(each))
    .or(page.getByLabel(name, { exact: true }))
}

const said = (each) => `${each.role} "${each.name}"`

async function visible(page, wanted, timeout) {
  const found = control(page, wanted).filter({ visible: true }).first()
  const shown = await found.waitFor({ state: "visible", timeout }).then(
    () => true,
    () => false,
  )
  if (shown) return found
  const names = ariaNames(await page.locator("body").ariaSnapshot()).filter(
    (each) => wanted.role === undefined || each.role === wanted.role,
  )
  throw new Miss(
    describeControl(wanted),
    nearest(wanted.name, names.map(said)),
    fullNames(wanted.name, names).map(said),
  )
}

async function saved(ctx) {
  const done = await ctx.page
    .locator('[data-save-status="saved"]')
    .first()
    .waitFor({ state: "attached", timeout: ctx.timeout })
    .then(
      () => true,
      () => false,
    )
  if (done) return
  const status = await ctx.page.locator("[data-save-status]").first().getAttribute("data-save-status")
  throw new Miss("the save status to read saved", [`it reads ${String(status)}`])
}

async function layers(ctx) {
  if (ctx.deck === undefined) throw new Miss("an open deck", ["open a deck first with new deck or open"])
  if ((await ctx.page.locator("[data-save-status]").count()) > 0) await saved(ctx)
  const { fold } = await readDoom(ctx.kit, { deck: ctx.deck, cookie: ctx.cookie })
  return Object.values(fold.nodes).filter((node) => node.parent != null && !["slide", "slideRow"].includes(node.type))
}

const layerName = (node) => node.name || node.text?.chars || node.id

async function layer(ctx, name) {
  const all = await layers(ctx)
  const found = all.filter((node) => node.name === name || node.text?.chars === name)
  if (found.length === 0)
    throw new Miss(
      `a layer named "${name}"`,
      nearest(
        name,
        all.map((node) => `${node.type} "${layerName(node)}"`),
      ),
    )
  const { page } = ctx
  const painted = (node) => page.locator(`[data-slide-box] [data-node="${node.id}"]`)
  for (const node of found) if ((await painted(node).count()) > 0) return { node, at: painted(node) }
  const [node] = found
  await page
    .locator("[data-slide-thumb]")
    .filter({ has: page.locator(`[data-node="${node.id}"]`) })
    .first()
    .click()
  await painted(node).waitFor({ state: "attached" })
  return { node, at: painted(node) }
}

async function centre(locator) {
  const box = await locator.boundingBox()
  if (box === null) throw new Miss("a painted layer", ["the layer has no box on screen"])
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function selectLayer(ctx, name, button, count) {
  const { page } = ctx
  const { node, at } = await layer(ctx, name)
  const spot = await centre(at)
  await page.mouse.click(spot.x, spot.y, { button, clickCount: count })
  if (button !== "left" || count !== 1) return `${node.type} ${node.id}`
  const outline = page.locator("[data-selection-outline]").first()
  await outline.waitFor({ state: "attached" })
  if ((await outline.getAttribute("data-selection-outline")) !== node.id) {
    await page.keyboard.down("ControlOrMeta")
    await page.mouse.click(spot.x, spot.y)
    await page.keyboard.up("ControlOrMeta")
    await page.locator(`[data-selection-outline="${node.id}"]`).waitFor({ state: "attached" })
  }
  return `${node.type} ${node.id}`
}

function recall(ctx) {
  return existsSync(ctx.memory) ? JSON.parse(readFileSync(ctx.memory, "utf8")) : { sessions: {} }
}

function remember(ctx, change) {
  writeFileSync(ctx.memory, JSON.stringify({ ...recall(ctx), ...change }))
}

async function signedIn(ctx, email = proofAccount) {
  if (ctx.cookie !== undefined && email === ctx.email) return
  const { sessions } = recall(ctx)
  const context = ctx.page.context()
  if (sessions[email] === undefined) {
    const signed = await ctx.kit.signIn(email)
    sessions[email] = { cookie: signed.cookie, browser: await context.cookies() }
    remember(ctx, { sessions })
  } else await context.addCookies(sessions[email].browser)
  ctx.cookie = sessions[email].cookie
  ctx.email = email
}

async function openEditor(ctx, address) {
  const { page } = ctx
  await page.goto(address, { timeout: ctx.openTimeout })
  if (address.split("?")[0] === "/s")
    await page.waitForURL((url) => /^\/s\/[^/]+/.test(url.pathname), { timeout: ctx.openTimeout })
  const deck = /^\/s\/([^/?#]+)/.exec(new URL(page.url()).pathname)?.[1]
  if (deck === undefined) return `at ${new URL(page.url()).pathname}`
  await deckShown(ctx, deck)
  await settleWithin(ctx, ctx.openTimeout)
  ctx.deck = deck
  remember(ctx, { last: { deck, email: ctx.email } })
  return `deck ${deck}`
}

async function deckShown(ctx, deck) {
  const { page } = ctx
  const shown = page.locator(`[data-editor-ready="${deck}"], [data-mobile-deck], [data-not-found]`).first()
  const ready = await shown.waitFor({ timeout: ctx.openTimeout }).then(
    () => true,
    () => false,
  )
  const missing = ready && (await shown.getAttribute("data-not-found")) !== null
  if (ready && !missing) return
  const heading = await page
    .locator("h1")
    .first()
    .textContent({ timeout: 1000 })
    .catch(() => undefined)
  const waited = missing ? "" : ` after ${String(ctx.openTimeout)} ms`
  throw new Miss(`deck ${deck} in the editor or the phone view`, [`${heading ?? "a page with no heading"}${waited}`])
}

async function settleWithin(ctx, timeout) {
  ctx.page.setDefaultTimeout(timeout)
  try {
    await settle(ctx.page)
  } finally {
    ctx.page.setDefaultTimeout(ctx.timeout)
  }
}

async function shotOf(ctx, step) {
  const { page } = ctx
  if (step.clip) return { clip: step.clip }
  if (step.layer) return { of: (await layer(ctx, step.layer)).at }
  if (step.control) return { of: await visible(page, step.control, ctx.timeout) }
  if (regions[step.region] === null) return {}
  const region = page.locator(regions[step.region]).first()
  if ((await region.count()) === 0) throw new Miss(`the ${step.region} (${regions[step.region]})`, ["not on this page"])
  return { of: region }
}

async function picture(ctx, step) {
  const label = step.label ?? step.region ?? (step.layer ? "layer" : step.control ? step.control.role : "region")
  const shot = await shotOf(ctx, step)
  return `${await ctx.kit.capture(label, shot)}.png`
}

async function agent(ctx, given) {
  await signedIn(ctx, ctx.email ?? proofAccount)
  ctx.call ??= await connectOutsideAgent(ctx.kit, ctx.cookie, "drive")
  const script = given.replaceAll("{deck}", ctx.deck ?? "").replaceAll("{result}", ctx.result ?? "")
  const answer = await ctx.call("execute", ctx.deck === undefined ? { script } : { deck: ctx.deck, script })
  if (answer?.ok !== true) throw new Miss("an accepted airdesign_execute", [JSON.stringify(answer).slice(0, 600)])
  const deck = ctx.deck ?? answer.deck
  const mark = ctx.page.locator("[data-agent-at-work]")
  const watching = deck !== undefined && (await ctx.page.locator(`[data-editor-ready="${deck}"]`).count()) > 0
  if (watching) await mark.waitFor({ state: "attached" })
  if (deck !== undefined && answer.runId !== undefined) await ctx.call("stop_run", { deck, runId: answer.runId })
  if (watching) await mark.waitFor({ state: "detached" })
  if (ctx.deck === undefined && answer.deck !== undefined) {
    ctx.deck = answer.deck
    remember(ctx, { last: { deck: ctx.deck, email: ctx.email } })
  }
  if (typeof answer.result === "string") ctx.result = answer.result
  const problems = answer.problems?.length ? ` problems ${JSON.stringify(answer.problems)}` : ""
  return `${JSON.stringify(answer.result ?? null).slice(0, 300)}${problems}`
}

async function readValue(ctx, step) {
  if (step.layers) return (await layers(ctx)).map((node) => `${node.type} "${layerName(node)}"`).join(", ")
  if (step.layer) {
    return JSON.stringify((await layer(ctx, step.layer)).node)
  }
  const found = await visible(ctx.page, step.control, ctx.timeout)
  return found.inputValue().catch(() => found.innerText())
}

const verbs = {
  "sign-in": async (ctx, step) => {
    ctx.call = undefined
    await signedIn(ctx, step.email)
    return ctx.email
  },
  "new-deck": async (ctx, step) => {
    await signedIn(ctx, ctx.email ?? proofAccount)
    if (step.style === undefined && step.format === undefined) return openEditor(ctx, "/s")
    ctx.deck = undefined
    const fields = JSON.stringify({ style: step.style, format: step.format })
    await agent(ctx, `createDeck(${fields})`)
    return openEditor(ctx, `/s/${ctx.deck}`)
  },
  "new-page": async (ctx, step) => {
    await signedIn(ctx, ctx.email ?? proofAccount)
    return openEditor(ctx, `/s?product=page&format=${step.format}`)
  },
  open: async (ctx, step) => {
    if (step.to === "last") {
      const { last } = recall(ctx)
      if (last === undefined) throw new Miss("this run's last deck", ["no drive opened a deck in this run yet"])
      await signedIn(ctx, last.email)
      return openEditor(ctx, `/s/${last.deck}`)
    }
    await signedIn(ctx, ctx.email ?? proofAccount)
    if (!step.to.startsWith("/")) return openEditor(ctx, `/s/${step.to}`)
    return openEditor(ctx, step.to.replaceAll("{deck}", ctx.deck ?? ""))
  },
  click: async (ctx, { target, button, count }) => {
    const { page } = ctx
    if (target.kind === "layer") return selectLayer(ctx, target.name, button, count)
    if (target.kind === "slide") {
      const entry = page.locator(`[data-slide-entry="${target.n}"]`).filter({ visible: true }).first()
      const shown = await entry.waitFor({ timeout: ctx.timeout }).then(
        () => true,
        () => false,
      )
      if (!shown)
        throw new Miss(`slide ${target.n}`, [`${await page.locator("[data-slide-entry]").count()} slides in the list`])
      await entry.click({ button, clickCount: count })
      return undefined
    }
    await (await visible(page, target, ctx.timeout)).click({ button, clickCount: count })
    return undefined
  },
  drag: async (ctx, step) => {
    const { page } = ctx
    const { at } = await layer(ctx, step.layer)
    const from = await centre(at)
    const slide = await page.locator("[data-slide-box]").boundingBox()
    const { fold } = await readDoom(ctx.kit, { deck: ctx.deck, cookie: ctx.cookie })
    const size = Object.values(fold.nodes).find((node) => node.type === "deck")?.size
    const scale = slide.width / (size?.w ?? 1920)
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x + step.dx * scale, from.y + step.dy * scale, { steps: 8 })
    await page.mouse.up()
    return undefined
  },
  fill: async (ctx, step) => {
    await (await visible(ctx.page, step.control, ctx.timeout)).fill(step.text)
    return undefined
  },
  type: async (ctx, step) => {
    await ctx.page.keyboard.type(step.text)
    return undefined
  },
  press: async (ctx, step) => {
    for (const key of step.keys) await ctx.page.keyboard.press(key)
    return undefined
  },
  see: async (ctx, step) => {
    if (!step.absent) {
      await visible(ctx.page, step, ctx.timeout)
      return undefined
    }
    const gone = await control(ctx.page, step)
      .filter({ visible: true })
      .first()
      .waitFor({ state: "hidden", timeout: ctx.timeout })
      .then(
        () => true,
        () => false,
      )
    if (!gone) throw new Miss(`${describeControl(step)} to be gone`, ["it is still showing"])
    return undefined
  },
  "wait-saved": async (ctx) => {
    await saved(ctx)
    return undefined
  },
  shot: async (ctx, step) => ({ picture: await picture(ctx, step) }),
  read: readValue,
  agent: (ctx, step) => agent(ctx, step.script),
  size: async (ctx, step) => {
    await ctx.page.setViewportSize({ width: step.width, height: step.height })
    return undefined
  },
  reload: async (ctx) => {
    await ctx.page.reload({ timeout: ctx.openTimeout })
    if (ctx.deck !== undefined && new URL(ctx.page.url()).pathname.startsWith("/s/")) await deckShown(ctx, ctx.deck)
    return undefined
  },
}

export async function runSteps(ctx, steps) {
  const results = []
  for (const [index, step] of steps.entries()) {
    const n = index + 1
    const started = performance.now()
    try {
      const done = await verbs[step.verb](ctx, step)
      const picture = typeof done === "object" ? done.picture : undefined
      const value = typeof done === "string" ? done : undefined
      results.push({ n, step: step.said, ok: true, ms: Math.round(performance.now() - started), picture, value })
    } catch (error) {
      const ms = Math.round(performance.now() - started)
      const stem = await ctx.kit.capture("failed").catch(() => undefined)
      const missed = error instanceof Miss
      results.push({
        n,
        step: step.said,
        ok: false,
        ms,
        picture: stem && `${stem}.png`,
        error: {
          looked: missed ? error.looked : step.said,
          instead: missed ? error.instead : [String(error?.message ?? error).split("\n")[0]],
          meant: missed ? error.meant : [],
          page: stem && `${stem}.aria.txt`,
        },
      })
      for (const rest of steps.slice(index + 1)) results.push({ n: results.length + 1, step: rest.said, skipped: true })
      break
    }
  }
  return results
}

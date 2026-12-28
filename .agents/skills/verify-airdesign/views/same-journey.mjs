import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { packageBuild } from "../../../../tooling/shared/package-build.mjs"
import { designContext, settle } from "../bin/browser.mjs"
import { connectOutsideAgent } from "../journeys/aira-panel.mjs"
import { clickSlide, node, selectNode } from "../look/doom-deck.mjs"
import { entry } from "../look/doom-slides.mjs"
import { exported, guestAddress, openShare, personTurnsPresentLinkOn, within } from "./views-journey.mjs"
import { wordsOnPage } from "./page-words.mjs"

export const screenNames = [
  "Editor, new deck",
  "Layout menu",
  "Editor",
  "Design panel, nothing selected",
  "Design panel, text selected",
  "Design panel, block selected",
  "Slide menu",
  "Slide list, two slides picked",
  "Slide menu, two slides picked",
  "Slide list, a slide skipped",
  "Grid view",
  "Share dialog",
  "Share dialog, make a template",
  "Export dialog",
  "Export dialog, a range",
  "Present options",
  "Present mode",
  "Present mode, the end",
  "Editor, narrow window",
  "Editor, opening",
  "Home",
  "Guest link",
  "Deck address, signed out, opening",
  "Deck address, signed out",
  "Chat deck view, opening",
  "Chat deck view",
  "Chat deck view, one slide",
  "Phone editor, opening",
  "Phone editor",
  "Phone editor, every slide",
  "Phone Home",
]
export const fileNames = ["made", "saved", "png", "pdf", "pptx"]

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
const firstLine = (error) =>
  String(error?.message ?? error)
    .split("\n")[0]
    .slice(0, 300)

const menu = '[data-slot="dropdown-menu-content"]'
const phoneScreen = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }

async function readWhenStill(page, file, tries = 6) {
  let before
  for (let at = 0; at < tries; at += 1) {
    await settle(page)
    await page.waitForFunction(() => document.getAnimations().every((each) => each.playState !== "running"))
    before = JSON.stringify(await page.evaluate(wordsOnPage))
    await page.screenshot({ path: file, animations: "disabled" })
    if (JSON.stringify(await page.evaluate(wordsOnPage)) === before) return JSON.parse(before)
  }
  throw new Error(`its words were still changing after ${String(tries)} readings`)
}

const slidesSaved = (page) => page.locator('[data-save-status="saved"]').first().waitFor({ state: "attached" })

async function makeDeck({ kit, page, cookie, screen }) {
  await page.goto("/")
  await page.locator("[data-decks-header] button:not([aria-pressed])").first().click()
  const choice = page.getByRole("menuitem").first()
  await choice.or(page.locator("[data-editor-ready]")).first().waitFor()
  if (await choice.isVisible()) await choice.click()
  const auto = page.getByRole("menuitem", { name: /^Auto/ })
  await auto.or(page.locator("[data-editor-ready]")).first().waitFor()
  if (await auto.isVisible()) await auto.click()
  await page.waitForURL((url) => /^\/s\/[^/]+/.test(url.pathname))
  await page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(page.url()).pathname.slice("/s/".length)
  const open = async () => (await kit.post(kit.doomRoutes.open, { deck }, cookie)).json
  const { nodes } = (await open()).fold
  const title = Object.values(nodes).find((each) => each.role === "title").id
  await screen("Editor, new deck", async () => page)
  await selectNode(page, title)
  await page.keyboard.press("Enter")
  await page.locator("[data-text-editor]").waitFor()
  await page.keyboard.press("ControlOrMeta+a")
  await page.keyboard.type("Renewals carried the quarter")
  await page.keyboard.press("Escape")
  await page.locator("[data-text-editor]").waitFor({ state: "detached" })
  await page.keyboard.press("Escape")

  await page.locator("[data-new-slide-layouts]").click()
  await screen("Layout menu", async () => {
    await page.locator("[data-layout-menu]:not([hidden])").waitFor()
    await page.locator("[data-layout-thumb-pending]").first().waitFor({ state: "detached" })
    return page
  })
  if (await page.locator("[data-layout-menu]").isHidden()) await page.locator("[data-new-slide-layouts]").click()
  await page.locator('[data-layout="blank"]').click()
  await entry(page, 2).waitFor()
  await slidesSaved(page)

  const call = await connectOutsideAgent(kit, cookie, "Claude Code")
  const slides = (await call("execute", { deck, script: "get().slides" })).result
  const placed = await call("execute", {
    deck,
    script: `insert({ kind: "block", block: "bar", parent: ${JSON.stringify(slides[1])}, title: "Renewals by region", box: { x: 120, y: 120 } })`,
  })
  if (placed?.ok !== true) throw new Error(`the agent could not place a block: ${JSON.stringify(placed).slice(0, 300)}`)
  await node(page, placed.result).waitFor()
  await call("stop_run", { deck, runId: placed.runId })
  await page.locator("[data-agent-at-work]").waitFor({ state: "detached" })

  const before = await page.locator("[data-slide-box] [data-node]").count()
  await page.keyboard.press("t")
  await clickSlide(page, 1200, 900)
  await page.locator("[data-text-editor]").waitFor()
  const typed = "Churn fell to 2.1%"
  await page.keyboard.type(typed)
  await page.keyboard.press("Escape")
  await page.locator("[data-text-editor]").waitFor({ state: "detached" })
  await page.keyboard.press("Escape")
  const words = page.locator("[data-slide-box] [data-node]").getByText(typed, { exact: true }).first()
  await words.waitFor()
  await page.keyboard.press("ControlOrMeta+z")
  await words.waitFor({ state: "detached" })
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await words.waitFor()
  if ((await page.locator("[data-slide-box] [data-node]").count()) !== before + 1)
    throw new Error("undo then redo did not leave one more layer")
  await slidesSaved(page)
  const saved = await open()
  const text = Object.values(saved.fold.nodes).find((each) => each.text?.chars === typed).id
  return { deck, open, title, text, block: placed.result }
}

async function walkEditor({ page, made, screen }) {
  const atRest = async () => {
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
    if ((await page.locator("[data-editor-grid]").count()) > 0)
      await page.locator('[data-editor-grid] header button[aria-pressed="false"]').click()
    await entry(page, 2).click()
    await page.locator('[data-slide-entry="2"][aria-current="true"]').waitFor()
  }
  const at = (name, reach) =>
    screen(name, async () => {
      await atRest()
      await reach?.()
      return page
    })
  const design = async (id) => {
    await page.locator('[role="toolbar"] [data-keeps-selection] button').nth(1).click()
    if (id !== undefined) await selectNode(page, id)
    await page.locator("[data-design-panel]").waitFor()
  }
  const pickBoth = async () => {
    await entry(page, 1).click({ modifiers: ["Shift"] })
    await page.locator('[data-slide-entry="1"][data-selected]').waitFor()
  }
  const slideMenu = async () => {
    await entry(page, 2).click({ button: "right" })
    await page.locator(`${menu} [role="menuitem"]`).first().waitFor()
  }
  const skip = async () => {
    await slideMenu()
    await page.locator(`${menu} [role="menuitem"]:not([aria-keyshortcuts])`).first().click()
  }

  await at("Editor")
  await at("Design panel, nothing selected", () => design())
  await at("Design panel, text selected", () => design(made.text))
  await at("Design panel, block selected", () => design(made.block))
  await at("Slide menu", slideMenu)
  await at("Slide list, two slides picked", pickBoth)
  await at("Slide menu, two slides picked", async () => {
    await pickBoth()
    await slideMenu()
  })
  await at("Slide list, a slide skipped", async () => {
    await skip()
    await page.locator('[data-slide-entry="2"][data-slide-skipped]').waitFor()
  })
  if ((await page.locator("[data-slide-entry][data-slide-skipped]").count()) > 0) {
    await atRest()
    await skip()
    await page.locator("[data-slide-entry][data-slide-skipped]").waitFor({ state: "detached" })
  }
  await at("Grid view", async () => {
    await page.locator("[data-editor-sidebar] [data-view-toggle]").click()
    await page.locator("[data-editor-grid]").waitFor()
  })
  await at("Share dialog", () => openShare(page, "share"))
  await at("Share dialog, make a template", async () => {
    await openShare(page, "share")
    await page.locator("[data-make-template-entry]").click()
    await page.locator("[data-share-tab]").first().waitFor({ state: "detached" })
  })
  if ((await page.locator("[data-share-dialog]").count()) > 0 && (await page.locator("[data-share-tab]").count()) === 0)
    await page.locator("[data-share-dialog] button").first().click()
  await at("Export dialog", () => openShare(page, "export"))
  await at("Export dialog, a range", async () => {
    await openShare(page, "export")
    await page.locator('[data-export-slides="range"]').click()
  })
  await at("Present options", async () => {
    await page.locator("[data-present-options]").click()
    await page.locator("[data-present-copy]").waitFor()
  })
  const present = async () => {
    await page.locator("[data-present-button]").click()
    await page.locator('[data-present-show][data-controls="false"]').waitFor()
  }
  await at("Present mode", present)
  await at("Present mode, the end", async () => {
    await present()
    await page.keyboard.press("ArrowRight")
    await page.locator("[data-present-end]").waitFor()
  })
  await atRest()
  const full = page.viewportSize()
  await page.setViewportSize({ width: 1100, height: full.height })
  await at("Editor, narrow window")
  await page.setViewportSize(full)
  await atRest()
}

async function whileHeld(page, path, address, work) {
  const gate = Promise.withResolvers()
  const held = (url) => url.pathname === path
  const hold = async (route) => {
    await gate.promise
    await route.fallback()
  }
  await page.route(held, hold)
  try {
    await page.goto(address)
    await work()
  } finally {
    gate.resolve()
    await page.unroute(held, hold)
  }
}

export default async function drive(kit) {
  const { out, limitSeconds } = JSON.parse(readFileSync(process.env.VIEWS_SPEC, "utf8"))
  mkdirSync(out, { recursive: true })
  const { page, context, doomRoutes, origin } = kit
  const screens = {}
  const files = {}
  const known = [[origin, "{origin}"]]
  const save = () => writeFileSync(path.join(out, "manifest.json"), `${JSON.stringify({ screens, files }, null, 2)}\n`)
  const screen = async (name, reach) => {
    try {
      const file = path.join(out, `${slug(name)}.png`)
      const words = await within(
        limitSeconds * 1000,
        name,
        (async () => {
          const shown = await reach()
          await shown.mouse.move(0, 0)
          return readWhenStill(shown, file)
        })(),
      )
      screens[name] = {
        picture: file,
        words: words.map((line) => known.reduce((said, [value, stand]) => said.replaceAll(value, stand), line)),
      }
    } catch (error) {
      screens[name] = { error: firstLine(error) }
    }
    save()
  }
  const file = async (name, work) => {
    try {
      files[name] = { file: await within(limitSeconds * 3000, name, work()) }
    } catch (error) {
      files[name] = { error: firstLine(error) }
    }
    save()
  }
  save()
  await context.addInitScript(() => {
    window.print = () => {}
  })
  const { cookie } = await kit.signIn("same@example.com")
  const made = await makeDeck({ kit, page, cookie, screen })
  const { deck } = made
  known.push([deck, "{deck}"])
  const keepSaved = (name) =>
    file(name, async () => {
      const saved = path.join(out, `${name}.json`)
      writeFileSync(saved, JSON.stringify(await made.open()))
      return saved
    })
  await keepSaved("made")
  await walkEditor({ page, made, screen })
  await keepSaved("saved")
  for (const format of ["png", "pdf", "pptx"])
    await file(format, () =>
      exported(page, format, path.join(out, format === "pdf" ? "export.pdf" : `export-${format}`), "all"),
    )
  const shared = await personTurnsPresentLinkOn(page, deck)
  const { guestRoutes } = await packageBuild(kit.repo, "@airdesign/catalog")
  const visitors = []
  const visit = async (options = {}) => {
    const visitor = await context.browser().newContext({ baseURL: origin, ...designContext, ...options })
    visitors.push(visitor)
    return visitor.newPage()
  }
  const opening = async (name, visitor, route, address) => {
    const reach = async () => {
      await visitor.locator('[aria-busy="true"]').first().waitFor({ state: "attached" })
      return visitor
    }
    await whileHeld(visitor, route.path, address, () => screen(name, reach))
  }
  const editor = `/s/${deck}`
  const view = `/deck-view.html?deck=${deck}`
  const signedIn = { storageState: await context.storageState() }
  try {
    await opening("Editor, opening", await visit(signedIn), doomRoutes.open, editor)
    await screen("Home", async () => {
      await page.goto("/")
      await page.locator(`[data-deck="${deck}"] [data-doom-slide]`).waitFor()
      return page
    })
    await screen("Guest link", async () => {
      const address = guestAddress(origin, shared)
      known.push([address.split("/").at(-1), "{link}"])
      const guest = await visit()
      await guest.goto(address)
      await guest.locator('[data-present-show][data-controls="false"] [data-present-slide]').first().waitFor()
      return guest
    })
    const stranger = await visit()
    await opening("Deck address, signed out, opening", stranger, guestRoutes.fold, editor)
    await screen("Deck address, signed out", async () => {
      await stranger.goto(editor)
      await stranger.locator("[data-guest-page]").waitFor()
      return stranger
    })
    const chat = await visit(signedIn)
    await opening("Chat deck view, opening", chat, doomRoutes.open, view)
    await screen("Chat deck view", async () => {
      await chat.goto(view)
      await chat.locator(`[data-deck-view-ready="${deck}"]`).waitFor()
      return chat
    })
    await screen("Chat deck view, one slide", async () => {
      await chat.locator("[data-view-tile]").nth(1).click()
      await chat.locator("[data-view-slide]").first().waitFor()
      return chat
    })
    const phone = await visit({ ...signedIn, ...phoneScreen })
    await opening("Phone editor, opening", phone, doomRoutes.open, editor)
    await screen("Phone editor", async () => {
      await phone.goto(editor)
      await phone.locator("[data-phone-slide] [data-view-slide]").waitFor()
      return phone
    })
    await screen("Phone editor, every slide", async () => {
      await phone.locator("[data-phone-grid-button]").click()
      await phone.locator("[data-phone-slide-grid]").waitFor()
      return phone
    })
    await screen("Phone Home", async () => {
      await phone.goto("/")
      await phone.locator(`[data-deck="${deck}"] [data-doom-slide]`).waitFor()
      return phone
    })
  } finally {
    for (const visitor of visitors) await visitor.close()
  }
}

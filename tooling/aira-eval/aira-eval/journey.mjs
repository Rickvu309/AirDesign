import assert from "node:assert/strict"
import { writeFileSync } from "node:fs"
import path from "node:path"
import { settle } from "../../../.agents/skills/verify-airdesign/bin/browser.mjs"
import { airaCopy } from "../../../.agents/skills/verify-airdesign/bin/product-copy.mjs"
import { connectOutsideAgent } from "../../../.agents/skills/verify-airdesign/journeys/aira-panel.mjs"
import { packageBuild } from "../../../scripts/package-build.mjs"
import { briefs, briefText, requirementFor } from "./briefs.mjs"
import { contactSheet, inspectSlides } from "./capture.mjs"
import { writeJson } from "./files.mjs"
import { savedChat, turnLog, watchAira, watchVisible } from "./observe.mjs"
import { scripted } from "./scripted.mjs"
import { seedDeck } from "./setup.mjs"

export default async function drive(kit) {
  const { id, sample, dir, live, timeout } = JSON.parse(process.env.AIRA_EVAL_JOB)
  const brief = briefs[id]
  const prompt = briefText(id)
  const { airaTextCap } = await packageBuild(kit.repo, "@airdesign/catalog", "aira-turn.js")
  assert(prompt.length < airaTextCap, `${id}: ${prompt.length} characters exceeds the brief limit`)
  const doom = await packageBuild(kit.repo, "@airdesign/doom")
  const { page } = kit
  const { cookie, email } = await kit.signIn()
  await page.goto("/s")
  await page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(page.url()).pathname.slice("/s/".length)
  const read = async () => {
    const { json } = await kit.post(kit.doomRoutes.open, { deck }, cookie)
    assert(json.ok, JSON.stringify(json))
    const fold = doom.readFold(json.fold)
    assert(fold, "The saved deck fold is invalid")
    return { wire: json, rev: json.rev, fold }
  }
  const execute = await connectOutsideAgent(kit, cookie, "Runner", (result) => result)
  const call = async (input) => {
    const result = await execute("execute", input)
    assert(result?.structuredContent?.ok, JSON.stringify(result?.structuredContent ?? result?.content))
    return result
  }
  let setupRun
  const seed = async (input) => {
    const { structuredContent } = await call({ ...input, ...(setupRun ? { runId: setupRun } : {}) })
    setupRun = structuredContent.runId ?? setupRun
    return structuredContent
  }
  await seedDeck(seed, deck, (await read()).fold, doom, brief)
  if (setupRun !== undefined) {
    const result = await execute("stop_run", { deck, runId: setupRun })
    assert(result?.structuredContent?.ok, JSON.stringify(result?.structuredContent))
  }
  const before = await read()
  const startingSlides = doom.slidesOf(before.fold)
  assert.equal(startingSlides.length, brief.fixture ? brief.minSlides : 1)
  const requirement = requirementFor(brief, startingSlides)
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await page.locator('[data-save-status="saved"]').waitFor({ state: "attached" })
  await settle(page)
  writeJson(path.join(dir, "before.json"), before.wire)

  if (!live) kit.aira(scripted({ id, brief, deck, slides: startingSlides, fold: before.fold, doom }))
  const stopWatching = watchAira(kit)
  const panel = page.locator("[data-aira-panel]")
  const composer = panel.getByRole("textbox", { name: airaCopy.askAira })
  const send = panel.getByRole("button", { name: "Send", exact: true })
  await composer.fill(prompt)
  await watchVisible(send)
  await send.click()
  const newChat = panel.getByRole("button", { name: airaCopy.newChat })
  const timedOut = await kit
    .expect(newChat)
    .toBeEnabled({ timeout })
    .then(
      () => false,
      () => true,
    )
  if (timedOut) {
    const stop = panel.getByRole("button", { name: "Stop", exact: true })
    if (await stop.isVisible()) await stop.click()
    await kit.expect(newChat).toBeEnabled({ timeout: 30_000 })
  }
  const chat = await savedChat(kit, deck, 15_000)
  const endedAt = chat.updated
  const { calls, shots } = await stopWatching()
  const panelText = await panel.locator('[data-role="assistant"]').last().innerText()
  writeFileSync(path.join(dir, "panel.txt"), `${panelText.trim()}\n`)
  writeJson(path.join(dir, "chat.json"), chat)
  writeJson(path.join(dir, "turns.json"), await turnLog(kit, email, calls))
  writeJson(path.join(dir, "exchange-wire.json"), { calls, shots })

  await page.locator('[data-save-status="saved"]').waitFor({ state: "attached" })
  const after = await read()
  writeJson(path.join(dir, "deck.json"), after.wire)
  const found = await inspectSlides({ call, deck, before, after, doom, shots })
  await contactSheet(page, found.images, path.join(dir, "contact.png"))
  await page.screenshot({ path: path.join(dir, "editor.png"), animations: "disabled" })
  const timing = { ...(await page.evaluate(() => window.airaEvalTiming)), endedAt, timedOut }
  assert(Number.isFinite(timing.sentAt) && endedAt >= timing.sentAt, "The composer did not capture a send")
  writeJson(path.join(dir, "run.json"), { brief: id, sample, requirement, timing, slides: found.slides })
}

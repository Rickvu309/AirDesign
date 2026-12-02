import { expect, type Page } from "@playwright/test"
import { settingsCopy } from "../../apps/web/src/copy/settings-copy.ts"
import { scriptOf } from "../../packages/agent/src/testing/change-script.ts"
import { test } from "./api-stack"
import { agentCall, connectClaudeCode } from "./claude-code"
import { openEditor } from "./editor-deck"

test.use({ viewport: { width: 1440, height: 900 } })

async function holdTrace(page: Page, holdCursor = false) {
  await page.evaluate((holdCursor) => {
    const animate = Element.prototype.animate
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args)
      if (this.closest("[data-agent-arrival], [data-slide-paint]") !== null) animation.pause()
      if (holdCursor && this.closest("[data-agent-cursor]") !== null) animation.pause()
      return animation
    }
  }, holdCursor)
}

test("a batch points to a visible ellipse instead of an off-slide layer", async ({ page, context, stack }) => {
  const opened = await openEditor(page, context, stack)
  await holdTrace(page, true)
  const call = agentCall(stack, await connectClaudeCode(stack, opened.cookie))
  const written = await call("execute", {
    deck: opened.deck,
    script: scriptOf([
      {
        op: "insert",
        kind: "text",
        parent: opened.slide,
        text: "Off-slide note",
        box: { x: 160, y: -500, w: 1200, h: 80 },
      },
      { op: "insert", kind: "shape", shape: "ellipse", parent: opened.slide, box: { x: 420, y: 420, w: 320, h: 200 } },
    ]),
  })
  expect(written.ok, JSON.stringify(written)).toBe(true)
  const canvas = page.locator("[data-slide-box]")
  const cursor = canvas.locator("[data-agent-cursor]")
  const ellipse = canvas.locator("[data-agent-arrival] ellipse")
  await expect(ellipse).toHaveCount(1)
  const shape = canvas.locator('[data-node][data-geometry="ellipse"]')
  const id = await shape.getAttribute("data-node")
  await expect(cursor).toHaveAttribute("data-target", id ?? "")
  await expect(cursor).toHaveText(settingsCopy.claudeCode)
  const contact = await cursor.evaluate((element) => {
    const travel = element.getAnimations().find((animation) => animation.id === "travel")
    const duration = travel?.effect?.getComputedTiming().duration
    if (travel === undefined || typeof duration !== "number") throw new Error("Expected a cursor flight")
    const drawing = element.getAnimations().find((animation) => animation.id === "draw")
    if (drawing === undefined) throw new Error("Expected a creation stroke")
    travel.currentTime = duration
    drawing.currentTime = duration
    return duration
  })
  expect(await shape.evaluate((element) => element.getAnimations()[0]?.effect?.getTiming().delay)).toBe(contact)
  const outline = await ellipse.boundingBox()
  if (outline === null) throw new Error("no outline around the ellipse")
  await expect
    .poll(async () =>
      cursor.evaluate((element, box) => {
        const { left, top } = element.getBoundingClientRect()
        return Math.abs(left - box.x - box.width / 2) <= 1 && Math.abs(top - box.y - box.height) <= 1
      }, outline),
    )
    .toBe(true)
  const ink = canvas.locator("[data-creation-stroke]")
  await expect(ink).toHaveCount(1)
  const distance = await ink.evaluate((line, contact) => {
    if (!(line instanceof SVGPolylineElement)) throw new Error("Expected the painted stroke")
    const pointer = line.closest("[data-slide-box]")?.querySelector("[data-agent-cursor]")
    const drawing = pointer?.getAnimations().find((animation) => animation.id === "draw")
    const paint = line.getAnimations()[0]
    const duration = drawing?.effect?.getComputedTiming().duration
    if (
      drawing === undefined ||
      pointer === undefined ||
      pointer === null ||
      paint === undefined ||
      typeof duration !== "number"
    )
      throw new Error("Expected the cursor to draw the stroke")
    drawing.currentTime = paint.currentTime = contact + duration / 2
    const progress = 1 - Number.parseFloat(getComputedStyle(line).strokeDashoffset)
    const screen = line.getScreenCTM()
    if (screen === null) throw new Error("Expected the stroke to be on screen")
    const tip = line.getPointAtLength(progress * line.getTotalLength()).matrixTransform(screen)
    const cursor = pointer.getBoundingClientRect()
    return Math.hypot(cursor.x - tip.x, cursor.y - tip.y)
  }, contact)
  expect(distance).toBeLessThan(2)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect(cursor).not.toHaveAttribute("data-target")
  await expect(ellipse).toHaveCount(0)
})

test("the cursor leaves when another tab removes the edited layer's frame", async ({ page, context, stack }) => {
  const opened = await openEditor(page, context, stack)
  await holdTrace(page, true)
  const canvas = page.locator("[data-slide-box]")
  const cursor = canvas.locator("[data-agent-cursor]")
  const call = agentCall(stack, await connectClaudeCode(stack, opened.cookie))
  const frame = await call("execute", {
    deck: opened.deck,
    script: scriptOf([{ op: "insert", kind: "frame", parent: opened.slide, box: { x: 400, y: 350, w: 500, h: 300 } }]),
  })
  expect(frame.ok, JSON.stringify(frame)).toBe(true)
  const group = canvas.locator(`[data-node="${String(frame.result)}"]`)
  await expect(group).toHaveCount(1)
  const nested = await call("execute", {
    deck: opened.deck,
    runId: frame.runId,
    script: scriptOf([
      {
        op: "insert",
        kind: "text",
        parent: frame.result,
        text: "Nested note",
        box: { x: 20, y: 20, w: 300, h: 80 },
      },
    ]),
  })
  expect(nested.ok, JSON.stringify(nested)).toBe(true)
  await expect(cursor).toHaveAttribute("data-target", String(nested.result))
  const inFlight = await cursor.evaluate((element) => {
    const travel = element.getAnimations().find((animation) => animation.id === "travel")
    if (travel === undefined) throw new Error("Expected a cursor flight")
    travel.currentTime = 55
    return getComputedStyle(element).transform
  })
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const removed = await stack.post(
    doomRoutes.edit.path,
    {
      deck: opened.deck,
      edit: {
        once: crypto.randomUUID(),
        author: { kind: "person", id: "another-tab" },
        writes: [{ node: frame.result, prop: "parent", value: null }],
      },
    },
    opened.cookie,
  )
  expect(removed.json).toMatchObject({ ok: true })
  await expect(group).toHaveCount(0)
  await expect(cursor).not.toHaveAttribute("data-target")
  await expect(cursor).toHaveCSS("transform", inFlight)
})

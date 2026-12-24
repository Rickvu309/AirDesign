import { expect } from "@playwright/test"
import { airaCopy, airaStarters, slideListCopy, undoCopy } from "../bin/product-copy.mjs"
import { openDoomDeck, readDoom } from "../look/doom-deck.mjs"

const requested = "Add a results grid to this slide"
const steer = "Keep it concise."
const askResult = "Lead with the claim. Then show the evidence."

export default async function drive(kit) {
  const { page, capture, note, aira, holdReply, airaRoutes, mcpRoutes } = kit
  const opened = await openDoomDeck(kit)
  const panel = page.locator("[data-aira-panel]")
  const composer = panel.getByRole("textbox")
  const chip = panel.locator("form [data-aira-target]")
  const entry = (number) => page.locator(`[data-slide-entry="${number}"]`)
  const nextTurn = () => page.waitForRequest((request) => new URL(request.url()).pathname === airaRoutes.turn.path)

  await expect(panel.getByRole("button", { name: airaStarters.deck.empty[0] })).toBeVisible()
  await capture("empty-starters")
  await panel.getByRole("button", { name: airaStarters.deck.empty[0] }).click()
  await expect(composer).toHaveValue(airaStarters.deck.empty[0])
  await expect(composer).toBeFocused()
  await expect(panel.getByRole("log")).toHaveCount(0)

  await page.getByRole("button", { name: slideListCopy.deck.addSlide, exact: true }).click()
  await expect(entry(2)).toHaveAttribute("aria-current", "true")
  await expect(panel.getByRole("button", { name: airaStarters.deck.deck[0] })).toBeVisible()
  await composer.fill("")
  await capture("deck-starters")
  const slides = async () =>
    Object.values((await readDoom(kit, opened)).fold.nodes).filter((node) => node.type === "slide")
  await expect.poll(async () => (await slides()).length).toBe(2)
  const second = (await slides()).find((slide) => slide.id !== opened.slide).id

  await entry(1).click()
  await expect(chip).toHaveText("Slide 1")
  await page.keyboard.press("ControlOrMeta+BracketRight")
  await expect(chip).toHaveText("Slide 2")
  await expect
    .poll(async () => {
      const nodes = await slides()
      const first = nodes.find((slide) => slide.id === opened.slide).parent.at
      const other = nodes.find((slide) => slide.id === second).parent.at
      return first > other
    })
    .toBe(true)
  await panel.getByRole("button", { name: airaCopy.removeTarget }).click()
  await expect(chip).toHaveCount(0)
  await entry(1).click()
  await entry(2).click()
  await expect(chip).toHaveText("Slide 2")
  await panel.getByRole("button", { name: airaStarters.deck.selection[0] }).click()
  await expect(composer).toHaveValue(airaStarters.deck.selection[0])
  await composer.fill(requested)
  await capture("selection")

  const before = (await readDoom(kit, opened)).fold.nodes
  aira([
    { name: "add-results-grid.sse", fill: { deck: opened.deck, slide: opened.slide } },
    { name: "ask-audience.sse" },
    { name: "turn.sse" },
  ])
  const tool = await holdReply(mcpRoutes.mcp)
  const sent = nextTurn()
  await composer.press("Enter")
  const scope = `Selected edit target (stable IDs): ${JSON.stringify({ slides: [opened.slide], layers: [] })}`
  expect((await sent).postDataJSON().messages.at(-1)).toEqual({
    role: "user",
    content: [
      { type: "text", text: scope },
      { type: "text", text: requested },
    ],
  })
  await tool.received
  const log = panel.getByRole("log")
  await expect(log.locator("[data-aira-target]")).toHaveText("Slide 2")

  await composer.fill("Remove this before it runs.")
  await composer.press("Enter")
  await panel.getByRole("button", { name: airaCopy.removeQueued }).click()
  await expect(panel.locator("[data-aira-queue]")).toHaveCount(0)
  await composer.fill(steer)
  await composer.press("Enter")
  await expect(panel.getByRole("list", { name: airaCopy.queued })).toContainText(steer)
  await page.mouse.move(740, 100)
  await capture("queue")
  await entry(1).click()
  const pickedUp = nextTurn()
  await tool.release()
  expect((await pickedUp).postDataJSON().messages.at(-1).content.slice(-2)).toEqual([
    { type: "text", text: scope },
    { type: "text", text: steer },
  ])
  await expect(panel.locator("[data-aira-queue]")).toHaveCount(0)
  await expect(log.getByText(airaCopy.pickedUp, { exact: true })).toBeVisible()
  const question = log.getByRole("group", { name: "Who will see the deck?" })
  await expect(question).toBeVisible()
  await expect(composer).toHaveAccessibleName(airaCopy.answerAira)
  await expect(question.getByRole("button", { name: airaCopy.useJudgment })).toBeVisible()
  await capture("question")

  const reply = nextTurn()
  await question.getByRole("button", { name: "The board" }).click()
  expect((await reply).postDataJSON().messages.at(-1).content).toEqual([
    { type: "tool_result", tool_use_id: "toolu_fixture_question", content: "The board" },
  ])
  await expect(log.getByText(askResult, { exact: true })).toBeVisible()
  await expect(question.locator("[data-aira-answer]")).toHaveText("The board")
  await expect(question.getByRole("button")).toHaveCount(0)
  await expect(panel.getByRole("button", { name: undoCopy.undo, exact: true })).toBeVisible()
  await capture("answered")

  const after = (await readDoom(kit, opened)).fold.nodes
  const subtree = (nodes, root) => {
    const children = Object.values(nodes).filter((node) => node.parent?.id === root)
    return [nodes[root], ...children.flatMap((child) => subtree(nodes, child.id))]
  }
  expect(subtree(after, second)).toEqual(subtree(before, second))
  expect(subtree(after, opened.slide).some((node) => node.text?.chars === "$4.2M")).toBe(true)
  note(
    "After slide reordering, Aira received the original slide ID. The saved results grid is on that slide and the other slide's subtree is unchanged.",
  )
  note(
    "The removed message stayed out of the continuation. The queued steer kept its target after navigation, and a question answer resumed the same request.",
  )

  aira([{ name: "ask-audience.sse" }, { name: "turn.sse" }])
  await composer.fill("Draft the opening for this deck.")
  await composer.press("Enter")
  const pending = log.getByRole("group", { name: "Who will see the deck?" }).last()
  await expect(pending.getByRole("button", { name: "The board" })).toBeVisible()
  const typed = nextTurn()
  await composer.fill("A finance committee that has never seen our work.")
  await composer.press("Enter")
  expect((await typed).postDataJSON().messages.at(-1).content).toEqual([
    {
      type: "tool_result",
      tool_use_id: "toolu_fixture_question",
      content: "A finance committee that has never seen our work.",
    },
  ])
  await expect(pending.locator("[data-aira-answer]")).toHaveText("A finance committee that has never seen our work.")
  await expect(log.getByText(askResult, { exact: true })).toHaveCount(2)
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(log.locator("[data-aira-target]").first()).toHaveText("Slide 2")
  await expect(log.getByText(airaCopy.pickedUp, { exact: true })).toBeVisible()
  await expect(pending.locator("[data-aira-answer]")).toHaveText("A finance committee that has never seen our work.")
  note(
    "A typed answer resumed the same request. The chip, pickup mark and question answer survived reopening the chat.",
  )
}

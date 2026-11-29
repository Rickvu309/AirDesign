export async function followEditedSlide({ kit, deck, first, cookie, view, execute, tell, ask, unfaulted }) {
  const { expect, capture, note } = kit
  const three = await execute({
    deck,
    script: `
      const second = insert({ kind: "slide", after: ${JSON.stringify(first)} })
      insert({ parent: second, kind: "text", textStyle: "title", text: "Where we went" })
      insert({ kind: "slide", after: second })
    `,
  })
  const third = three.structuredContent.result
  const editThird = {
    deck,
    script: `insert({ parent: ${JSON.stringify(third)}, kind: "text", textStyle: "title", text: "Where we go next", box: { x: 120, y: 240, w: 1580, h: 210 } })`,
  }
  await tell("view", "ui/notifications/tool-input", { arguments: editThird })
  const edited = await execute(editThird)
  expect(edited.structuredContent).not.toHaveProperty("screenshots")
  const layer = edited.structuredContent.result
  const saved = await kit.post(kit.doomRoutes.open, { deck }, cookie)
  expect(saved.json.fold.nodes[layer].text.chars).toBe("Where we go next")
  const tile = view.locator(`[data-view-tile="${third}"]`)
  await unfaulted(expect(tile.locator(`[data-node="${layer}"]`)).toBeVisible())
  await expect(tile).not.toHaveAttribute("aria-current", "true")
  await tell("view", "ui/notifications/tool-result", edited)
  await ask("view", "ping", {})
  await expect(view.locator("[data-view-tile]").nth(2)).toHaveAttribute("data-view-tile", third)
  await unfaulted(expect(tile).toHaveAttribute("aria-current", "true"))
  await capture("chat-view-edited-slide")
  await tile.click()
  await unfaulted(expect(view.locator(`[data-view-slide="${third}"]`)).toBeVisible())
  note(
    `An outside agent edited slide 3 (${third}) without screenshot(). Its grid tile painted the edit at once, and the chat made slide 3 current as soon as it received the answer.`,
  )
}

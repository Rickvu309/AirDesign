import { expect } from "@playwright/test"
import { airaCopy } from "../../apps/web/src/copy/aira-copy.ts"
import { test } from "./api-stack"
import { openEditor } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 }, locale: "en-US" })

for (const [reducedMotion, fade] of [
  ["no-preference", "ink-in"],
  ["reduce", "ink-fade"],
] as const) {
  test(`each word Aira writes fades in once and then rests as plain text while she works on, motion ${reducedMotion}`, async ({
    page,
    context,
    stack,
  }) => {
    await page.addInitScript(() => {
      document.addEventListener("animationstart", ({ target, animationName }) => {
        if (target instanceof HTMLElement && target.classList.contains("ink-word"))
          target.dataset.faded = `${target.dataset.faded ?? ""}${animationName}`
      })
    })
    await openEditor(page, context, stack)
    await page.emulateMedia({ reducedMotion })
    const text = "Revenue grew in every quarter and churn fell to its lowest point. ".repeat(10)
    stack.aira({ name: "scripted-text.sse", holdAfter: 3, fill: { text: JSON.stringify(text) } })
    const held = stack.hold()
    const side = page.locator("[data-editor-panel]")
    await side.getByRole("textbox", { name: airaCopy.askAira }).fill("How did the year go?")
    await page.keyboard.press("Enter")
    await held
    const words = side.locator(".ink-word")
    await expect(words).toHaveCount(120)
    const fades = () => words.evaluateAll((all) => [...new Set(all.map((word) => word.dataset.faded))])
    await expect.poll(fades).toEqual([fade])
    const layers = () =>
      words.evaluateAll((all) => {
        const paint = (element: Element) => {
          const { filter, opacity, transform, willChange } = getComputedStyle(element)
          return [filter, opacity, transform, willChange].join()
        }
        return all.filter((word) => word.getAnimations().length > 0 || paint(word) !== paint(word.parentElement!))
          .length
      })
    await expect.poll(layers).toBe(0)
    await expect(words).toHaveCount(120)
    stack.release()
    await expect(words).toHaveCount(0)
    await expect(side.getByText("Revenue grew in every quarter").first()).toBeVisible()
  })
}

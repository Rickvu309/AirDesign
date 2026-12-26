import { expect, type Page } from "@playwright/test"
import { designCopy } from "../../apps/web/src/copy/design-copy"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { fillCopy, fillWords } from "../../apps/web/src/copy/fill-copy"
import { test } from "./api-stack"
import { clickSlide, landNodes, openEditor, savedNode, spot } from "./editor-deck"
import { designDoom, typeInto } from "./editor-design"

test.use({ viewport: { width: 1600, height: 1000 } })

const section = (page: Page, title: string) => page.locator(`[data-design-panel] [data-design-section="${title}"]`)
const unheld = [fillWords.scaled!, fillWords.rotateWithShape!, fillWords.kind!, fillWords.l!]

async function showsOnlyWhatDoomKeeps(page: Page, title: string) {
  const shown = section(page, title)
  await expect(shown.getByText(fillWords.shade!, { exact: true })).toBeVisible()
  for (const word of unheld) await expect(shown.getByText(word, { exact: true })).toHaveCount(0)
}

test("a gradient on a shape and the slide background shows only stops, direction and angle, and From center saves a radial one", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  await landNodes(stack, opened, [
    {
      id: "t:1",
      type: "shape",
      parent: opened.slide,
      props: {
        box: spot(200, 200, 400, 300),
        geometry: { kind: "rect" },
        fills: [
          {
            kind: "gradient",
            shape: "linear",
            angle: 90,
            stops: [
              { at: 0, color: { var: "accent1" } },
              { at: 1, color: { var: "background" } },
            ],
          },
        ],
      },
    },
  ])
  const saved = async (id: string) => (await savedNode(stack, opened, id)) as Record<string, any>
  await expect(page.locator('[data-slide-box] [data-node="t:1"]')).toBeVisible()

  await clickSlide(page, 400, 350)
  await showsOnlyWhatDoomKeeps(page, fillCopy.section)
  await section(page, fillCopy.section).getByRole("button", { name: fillWords.path!, exact: true }).click()
  await expect.poll(async () => (await saved("t:1")).fills[0].shape).toBe("radial")
  await showsOnlyWhatDoomKeeps(page, fillCopy.section)

  await page.locator("[data-editor-stage]").click({ position: { x: 20, y: 20 } })
  await section(page, designCopy.background).getByRole("button", { name: fillWords.gradient, exact: true }).click()
  await expect.poll(async () => (await saved(opened.slide)).fills?.[0]?.kind).toBe("gradient")
  await showsOnlyWhatDoomKeeps(page, designCopy.background)
})

test("a typed opacity fades one stop, and typed numbers move and stretch a radial gradient", async ({
  page,
  context,
  stack,
}) => {
  const stops = [
    { at: 0, color: { var: "accent1" } },
    { at: 1, color: { var: "background" } },
  ]
  const opened = await designDoom(page, context, stack, (slide) => [
    {
      id: "t:1",
      type: "shape",
      parent: slide,
      props: {
        box: spot(200, 200, 400, 300),
        geometry: { kind: "rect" },
        fills: [{ kind: "gradient", shape: "radial", angle: 0, stops }],
      },
    },
  ])
  const paint = async () => ((await savedNode(stack, opened, "t:1")) as Record<string, any>).fills[0]
  await clickSlide(page, 400, 350)
  const fill = section(page, fillCopy.section)
  const field = (name: string) => fill.getByRole("textbox", { name, exact: true })
  const last = fill.getByRole("group", { name: designCopy.stop(2), exact: true })
  await typeInto(last.getByRole("textbox", { name: fillWords.opacity, exact: true }), "0")
  await expect.poll(async () => (await paint()).stops).toEqual([stops[0], { ...stops[1], opacity: 0 }])
  await typeInto(field(fillWords.centerX), "25")
  await expect.poll(async () => (await paint()).center).toEqual({ x: 0.25, y: 0.5 })
  await typeInto(field(fillWords.height), "60")
  await expect.poll(async () => (await paint()).radius).toEqual({ x: 0.5, y: 0.3 })
  await expect(field(fillWords.width)).toHaveValue("100")
})

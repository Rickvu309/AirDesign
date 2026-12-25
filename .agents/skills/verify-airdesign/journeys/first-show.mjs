import { accountCopy, homeCopy, showtimeCopy, showtimeTopics } from "../bin/product-copy.mjs"

const asked = "why cats run the internet"

export async function withoutShow(page) {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return kind === "webgl2" ? null : getContext.call(this, kind, ...rest)
    }
  })
}

async function withGraphicsCard(page) {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype
    HTMLCanvasElement.prototype.getContext = function (kind, options) {
      return getContext.call(this, kind, { ...options, failIfMajorPerformanceCaveat: false })
    }
    const { getExtension } = WebGL2RenderingContext.prototype
    WebGL2RenderingContext.prototype.getExtension = function (name) {
      return name === "WEBGL_debug_renderer_info" ? null : getExtension.call(this, name)
    }
  })
}

export default async function drive(kit) {
  const { page, expect, aira, capture, post, accountRoutes, doomRoutes, note } = kit
  const show = page.getByRole("dialog", { name: showtimeCopy.title })
  const topic = show.getByRole("textbox", { name: showtimeCopy.topic })
  const slow = { timeout: 60_000 }

  await withGraphicsCard(page)
  await page.setViewportSize({ width: 960, height: 600 })
  await kit.signIn(undefined, { nameless: true })
  await page.goto("/")
  await expect(show.getByLabel(showtimeCopy.welcome)).toBeVisible(slow)
  await page.keyboard.press("Escape")
  await expect(page.getByRole("heading", { name: accountCopy.nameTitle })).toBeVisible()

  const { cookie } = await kit.signIn(undefined, { nameless: true })
  await page.goto("/")
  await show.getByLabel(showtimeCopy.welcome).fill("Ada Halden", slow)
  await capture("name")
  await show.getByRole("button", { name: showtimeCopy.enter }).click()
  await expect(topic).toBeVisible(slow)
  expect((await post(accountRoutes.profile, {}, cookie)).json.account.name).toBe("Ada Halden")
  await expect(show.getByRole("button", { name: showtimeTopics[0] })).toBeVisible()
  await show.getByRole("button", { name: showtimeCopy.skip }).click()
  await expect(show).toHaveCount(0)

  await page.getByRole("button", { name: homeCopy.makeFirstFile }).click()
  await topic.fill(asked, slow)
  await capture("topic")
  aira([{ name: "added-results-grid.sse" }])
  await show.getByRole("button", { name: showtimeCopy.help }).click()
  await page.waitForURL(/\/s\/[^/?]+/)
  for (const keys of ["ControlOrMeta+a", "ControlOrMeta+x", "ControlOrMeta+z", "t"]) await page.keyboard.press(keys)
  await expect(show).toHaveCount(0, slow)
  const deck = new URL(page.url()).pathname.split("/").at(-1)
  await expect(page.getByRole("log").getByText(asked, { exact: true })).toBeVisible()
  await expect
    .poll(async () => {
      const { nodes } = (await post(doomRoutes.open, { deck }, cookie)).json.fold
      return Object.values(nodes).flatMap(({ text }) => text?.chars ?? [])
    })
    .toEqual(expect.arrayContaining(["Why cats run the internet", "Ada Halden"]))
  await capture("first-file")
  note(
    "Escape gives the plain name page. The name is saved, Skip lands on All files, and Make your first file opens the show at the topic. The file on the server has the title and the name on its first slide, Aira has the request, and keys pressed during the show left the file alone.",
  )
}

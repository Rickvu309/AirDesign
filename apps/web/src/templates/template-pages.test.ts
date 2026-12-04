import { expect, it } from "vitest"
import type { ListedTemplate } from "./listed-template"
import { morePool, type TemplatePage } from "./template-pages"

const card = (id: string) => ({ id }) as ListedTemplate
const page = (ids: readonly string[], next?: string): TemplatePage => ({ templates: ids.map(card), next })
const ids = (pool: TemplatePage | undefined) => pool?.templates.map((each) => each.id)

it("adds the next page without repeating a card republished mid-session", async () => {
  const held = page(["a", "b", "c"], "c")
  const grown = await morePool(held, async (after) => (after === "c" ? page(["b", "d"], "d") : "restart"))
  expect(ids(grown)).toEqual(["a", "b", "c", "d"])
  expect(grown?.next).toBe("d")
})

it("starts over from the first page when the cursor is no longer listed", async () => {
  const asked: (string | undefined)[] = []
  const held = page(["a", "gone"], "gone")
  const fresh = await morePool(held, async (after) => {
    asked.push(after)
    return after === undefined ? page(["b", "a"], "a") : "restart"
  })
  expect(asked).toEqual(["gone", undefined])
  expect(ids(fresh)).toEqual(["b", "a"])
})

it("keeps what it has when the next page fails to load", async () => {
  expect(await morePool(page(["a"], "a"), async () => undefined)).toBeUndefined()
})

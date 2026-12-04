import { templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterAll, beforeAll, expect, it } from "vitest"

import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let author: Person

beforeAll(async () => {
  stack = await sharingStack()
  author = await stack.person("author")
})

afterAll(async () => {
  await stack.close()
})

it("lists each preview without the per-layer revisions a picture never reads", async () => {
  const deck = await stack.deckOf(author)
  const template = await stack.seedTemplate(deck, author)
  expect(await stack.post(templateRoutes.publish.path, { template }, author)).toMatchObject({ ok: true })
  const stored = (await stack.admin.query("select preview_fold from deck.template where id = $1", [template])).rows[0]
    .preview_fold as { readonly nodes: object; readonly revs: object }

  const answer = await stack.post(templateRoutes.list.path, { scope: "mine" }, author)
  const listed = (answer.templates as { template: string; preview: { nodes: object; revs: object } }[]).find(
    (each) => each.template === template,
  )

  expect(Object.keys(stored.revs).length).toBeGreaterThan(0)
  expect(listed?.preview.nodes).toEqual(stored.nodes)
  expect(listed?.preview.revs).toEqual({})
  expect(doom.readFold(listed?.preview)).toBeDefined()
  expect(JSON.stringify(listed?.preview).length).toBe(
    JSON.stringify(stored).length - JSON.stringify(stored.revs).length + 2,
  )
})

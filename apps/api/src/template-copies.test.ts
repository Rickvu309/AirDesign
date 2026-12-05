import { templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

import { startIds } from "./doom/doom-start.js"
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

const pictures = 6

async function templateWithPictures() {
  const deck = await stack.deckOf(author)
  const writes: doom.Write[] = []
  let at: string | null = null
  for (let index = 1; index <= pictures; index += 1) {
    const sha = await stack.upload(author, deck, Buffer.from(`picture ${String(index)} of ${deck}`))
    const node = doom.nodeId(`p:${String(index)}`)
    at = doom.orderKeyBetween(at as never, null)
    const box = { x: index * 10, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false }
    writes.push(
      { node, prop: "type", value: "shape" },
      { node, prop: "parent", value: { id: startIds.slide, at } },
      { node, prop: "box", value: box },
      { node, prop: "fills", value: [{ kind: "image", asset: sha, fit: "fill" }] },
    )
  }
  expect(await stack.edit(author, deck, writes)).toMatchObject({ ok: true })
  const template = await stack.seedTemplate(deck, author)
  expect(await stack.post(templateRoutes.publish.path, { template }, author)).toMatchObject({ ok: true })
  return template
}

it("copies a used template's pictures inside storage, several at a time, without reading them into the API", async () => {
  const template = await templateWithPictures()
  const store = stack.store
  const copy = store.copy.bind(store)
  let running = 0
  let most = 0
  let read = 0
  const slow =
    <Args extends unknown[], Result>(real: (...args: Args) => Promise<Result>) =>
    async (...args: Args) => {
      running += 1
      most = Math.max(most, running)
      await new Promise((resolve) => setTimeout(resolve, 20))
      running -= 1
      return real(...args)
    }
  const spies = [
    vi.spyOn(store, "read").mockImplementation(
      slow(async (key: string) => {
        read += 1
        return store.objects.get(key)?.slice()
      }),
    ),
    vi.spyOn(store, "copy").mockImplementation(slow(copy)),
  ]
  try {
    expect(await stack.post(templateRoutes.use.path, { template }, author)).toMatchObject({ ok: true })
  } finally {
    for (const spy of spies) spy.mockRestore()
  }
  expect({ read, most }).toEqual({ read: 0, most: pictures })
})

import { createHash } from "node:crypto"

import { deckRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"

import type { OriginalUpload } from "./platform/original-store.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("signed")
})

afterAll(async () => {
  await stack.close()
})

const page = Buffer.from("<!doctype html><script>parent.postMessage(document.cookie, '*')</script>")

async function sent(deck: string, bytes: Buffer, headers: Readonly<Record<string, string>>) {
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const signed = (await stack.post(
    deckRoutes.mediaUpload.path,
    { deck, bytes: bytes.length, sha256 },
    owner,
  )) as OriginalUpload & { ok: boolean }
  stack.store.put(signed.url, bytes, { ...signed.headers, ...headers })
  return sha256
}

it.for([
  ["a page named as a picture", { "content-type": "text/html" }],
  ["an SVG shown in place", { "content-type": "image/svg+xml", "content-disposition": "inline" }],
] as const)("serves a file a tab stored as %s only as a file to save", async ([, headers]) => {
  const deck = await stack.deckOf(owner)
  const sha256 = await sent(deck, page, headers)
  const signed = await stack.post(deckRoutes.media.path, { deck, sha256 }, owner)
  expect(signed.ok).toBe(true)
  expect(stack.store.served(signed.url as string).headers).toEqual({
    "content-type": "application/octet-stream",
    "content-disposition": "attachment",
  })
})

it("refuses a download address whose answer type, disposition or name was changed", async () => {
  const deck = await stack.deckOf(owner)
  const sha256 = await sent(deck, page, { "content-type": "text/html" })
  const { url } = (await stack.post(deckRoutes.media.path, { deck, sha256 }, owner)) as { url: string }
  const changed = (edit: (address: URL) => void) => {
    const address = new URL(url)
    edit(address)
    return address.href
  }
  for (const address of [
    changed((each) => each.searchParams.set("response-content-type", "text/html")),
    changed((each) => each.searchParams.set("response-content-disposition", "inline")),
    changed((each) => each.searchParams.delete("response-content-type")),
    changed((each) => (each.pathname = `${each.pathname}.svg`)),
  ])
    expect(() => stack.store.served(address)).toThrow()
  expect(Buffer.from(stack.store.served(url).bytes).equals(page)).toBe(true)
})

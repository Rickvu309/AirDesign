import { templateRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"

import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let author: Person
let reader: Person

beforeAll(async () => {
  stack = await sharingStack()
  author = await stack.person("author")
  reader = await stack.person("reader")
})

afterAll(async () => {
  await stack.close()
})

async function published(visibility: "restricted" | "community"): Promise<string> {
  const template = await stack.seedTemplate(await stack.deckOf(author), author)
  await stack.post(templateRoutes.publish.path, { template }, author)
  await stack.post(templateRoutes.visibility.path, { template, visibility }, author)
  return template
}

const page = (after: string | undefined, who = reader) =>
  stack.post(templateRoutes.list.path, { scope: "community", limit: 1, ...(after === undefined ? {} : { after }) }, who)

it("pages Community from a cursor the reader can list", async () => {
  const older = await published("community")
  const newer = await published("community")
  const first = await page(undefined)
  expect(first.templates.map((each: { template: string }) => each.template)).toEqual([newer])
  const second = await page(first.next)
  expect(second.templates.map((each: { template: string }) => each.template)).toEqual([older])
})

it("refuses a cursor naming a template outside the scope, so the answer says nothing about it", async () => {
  const hidden = await published("restricted")
  expect(await page(hidden)).toEqual({ ok: false, refusal: "field" })
  expect(await page("never-made")).toEqual({ ok: false, refusal: "field" })
  expect((await stack.post(templateRoutes.list.path, { scope: "mine", after: hidden }, author)).ok).toBe(true)
})

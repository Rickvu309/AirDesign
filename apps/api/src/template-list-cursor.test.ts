import { doomRoutes, templateRoutes } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { afterAll, beforeAll, expect, it } from "vitest"

import { type Answer, type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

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

async function made(who: Person, product: Product, at: number): Promise<string> {
  const deck = `listed${who.email.replace(/\W/g, "").slice(0, 12)}${String(at)}`
  expect(await stack.post(doomRoutes.create.path, { deck, product }, who)).toMatchObject({ ok: true })
  const { template } = await stack.post(templateRoutes.make.path, { deck, keepImages: false }, who)
  return template.template as string
}

const listed = (who: Person, asked: object) => stack.post(templateRoutes.list.path, { scope: "mine", ...asked }, who)
const idsOf = ({ templates }: Answer) => (templates as { template: string }[]).map((each) => each.template)

it("pages one product's templates without a skip or a repeat, and says every product the scope holds", async () => {
  const maker = await stack.person("maker")
  const order = ["page", "deck", "page", "deck", "page"] as const
  const templates: { product: Product; template: string }[] = []
  for (const [at, product] of order.entries()) templates.push({ product, template: await made(maker, product, at) })
  for (const product of ["deck", "page"] as const) {
    const seen: string[] = []
    let after: string | undefined
    do {
      const answer = await listed(maker, { product, limit: 1, ...(after === undefined ? {} : { after }) })
      expect(answer.products).toEqual(["deck", "page"])
      seen.push(...idsOf(answer))
      after = answer.next
    } while (after !== undefined)
    expect(seen.toSorted()).toEqual(
      templates
        .filter((each) => each.product === product)
        .map((each) => each.template)
        .toSorted(),
    )
  }
  expect(idsOf(await listed(maker, {}))).toHaveLength(order.length)
})

it("keeps the cursor to its scope beside a product", async () => {
  const hidden = await published("restricted")
  const asked = { scope: "community", product: "deck", after: hidden }
  expect(await stack.post(templateRoutes.list.path, asked, reader)).toEqual({ ok: false, refusal: "field" })
})

it("says only the products this viewer's scope holds", async () => {
  const keeper = await stack.person("keeper")
  expect((await listed(keeper, {})).products).toEqual([])
  await made(keeper, "page", 0)
  expect((await listed(keeper, {})).products).toEqual(["page"])
  const none = await listed(keeper, { product: "deck" })
  expect(none.products).toEqual(["page"])
  expect(none.templates).toEqual([])
})

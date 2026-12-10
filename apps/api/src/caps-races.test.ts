import { type DeckId, shareRoutes, storedPicture, templateLimits, templateRoutes } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"
import { createHash } from "node:crypto"
import { afterAll, beforeAll, expect, it } from "vitest"

import { uploadMedia } from "./doom/media.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("owner")
})

afterAll(async () => {
  await stack.close()
})

const racers = 40
const rounds = 4
const sha = (label: string) => storedPicture(createHash("sha256").update(label).digest("hex"))
const counted = async (sql: string, id: string) => Number((await stack.admin.query(sql, [id])).rows[0].count)

async function pictureRound() {
  const deck = await stack.deckOf(owner)
  const each = 4_000_000
  const filled = limits.bytes - each - 1_000
  await stack.admin.query("insert into deck.media (key, deck, sha256, bytes) values ($1, $2, $3, $4)", [
    `filled/${deck}`,
    deck,
    sha(`filled ${deck}`),
    filled,
  ])

  await Promise.all(
    Array.from({ length: racers }, (_, at) =>
      uploadMedia(
        stack.deck,
        { deck: deck as DeckId, bytes: each, sha256: sha(`${deck} ${String(at)}`) },
        owner.email,
        stack.store,
      ),
    ),
  )

  const held = await stack.admin.query("select sum(bytes) as total from deck.media where deck = $1", [deck])
  return Number(held.rows[0].total) - filled
}

const roundsOf = async (round: () => Promise<number>) => {
  const found: number[] = []
  for (let at = 0; at < rounds; at += 1) found.push(await round())
  return found
}

it("keeps a deck's pictures under its byte cap when uploads land at once", async () => {
  expect(await roundsOf(pictureRound)).toEqual(Array.from({ length: rounds }, () => 4_000_000))
})

async function filledShares(into: string, id: string, role = "") {
  await stack.admin.query(
    `insert into deck.${into} select $1, 'filled' || g || '@example.com'${role} from generate_series(1, $2::integer) g`,
    [id, templateLimits.people - 1],
  )
}

async function deckShareRound() {
  const deck = await stack.deckOf(owner)
  await filledShares("deck_share (deck_id, email, role)", deck, ", 'can-view'")

  await Promise.all(
    Array.from({ length: racers }, (_, at) =>
      stack.post(shareRoutes.share.path, { deck, email: `racer${String(at)}@example.com`, role: "can-view" }, owner),
    ),
  )

  return counted("select count(*) from deck.deck_share where deck_id = $1", deck)
}

it("keeps a deck's people under the share cap when invites land at once", async () => {
  expect(await roundsOf(deckShareRound)).toEqual(Array.from({ length: rounds }, () => templateLimits.people))
})

async function templateShareRound() {
  const template = await stack.seedTemplate(await stack.deckOf(owner), owner)
  await filledShares("template_share (template_id, email)", template)

  await Promise.all(
    Array.from({ length: racers }, (_, at) =>
      stack.post(templateRoutes.share.path, { template, email: `racer${String(at)}@example.com` }, owner),
    ),
  )

  return counted("select count(*) from deck.template_share where template_id = $1", template)
}

it("keeps a template's people under the share cap when invites land at once", async () => {
  expect(await roundsOf(templateShareRound)).toEqual(Array.from({ length: rounds }, () => templateLimits.people))
})

import { shareRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest"

import { mailboxOf } from "./platform/mail-limit.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack({ inviteMails: { perAddress: 10, perDay: 2000 } })
})

afterAll(async () => {
  await stack.close()
})

beforeEach(async () => {
  await stack.admin.query("delete from deck.invite_mail")
})

async function invite(by: Person): Promise<unknown> {
  const deck = await stack.deckOf(by)
  return (await stack.post(shareRoutes.share.path, { deck, email: stack.emailOf("reader"), role: "can-view" }, by))
    .invite
}

async function sentBy(senders: string, count: number): Promise<void> {
  await stack.admin.query(
    `insert into deck.invite_mail (owner, target, email, mailbox, sender)
     select 'seed' || n || '@seed.example', 'deck:seed' || n, 'seed' || n || '@reader.example',
       'seed' || n || '@reader.example', replace($1, '#', n::text)
     from generate_series(1, $2) n`,
    [senders, count],
  )
}

it("counts a sender's invites by their mailbox, so plus-tagged accounts of one inbox share fifty a day", async () => {
  const name = `tagger${String(Date.now())}`
  const first = await stack.signIn(`${name}@gmail.com`)
  await sentBy(mailboxOf(first.email), 49)
  expect(await invite(first)).toBe("sent")
  const second = await stack.signIn(`${name}+second@gmail.com`)
  expect(await invite(second)).toBe("held")
})

it("caps the senders at one company domain at 500 invite mails a day together, and leaves everyone else's", async () => {
  await sentBy("sender#@catchall.example", 500)
  expect(await invite(await stack.signIn(stack.emailOf("new").replace("example.com", "catchall.example")))).toBe("held")
  expect(await invite(await stack.person("elsewhere"))).toBe("sent")
  await sentBy("sender#@gmail.com", 500)
  expect(await invite(await stack.signIn(`${String(Date.now())}someone@gmail.com`))).toBe("sent")
})

import { accountRoutes, shareRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, expect, it } from "vitest"

import { mailboxOf } from "./platform/mail-limit.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack({ inviteMails: { perAddress: 3, perDay: 10 } })
})

afterAll(async () => {
  await stack.close()
})

async function invite(by: Person, email: string): Promise<unknown> {
  const deck = await stack.deckOf(by)
  return (await stack.post(shareRoutes.share.path, { deck, email, role: "can-view" }, by)).invite
}

it("caps invite mail to one mailbox across senders, tags and a deleted sender", async () => {
  const first = await stack.person("first")
  const second = await stack.person("second")
  const mailbox = stack.emailOf("target")
  const [name, domain] = mailbox.split("@")
  const tagged = `${name}+deck@${domain}`
  expect([await invite(first, mailbox), await invite(first, mailbox), await invite(second, tagged)]).toEqual([
    "sent",
    "sent",
    "sent",
  ])
  expect(await invite(second, mailbox)).toBe("held")
  await stack.post(accountRoutes.delete.path, { email: first.email }, first)
  const again = await stack.signIn(first.email)
  expect(await invite(again, `${name}+again@${domain}`)).toBe("held")
  expect(stack.invitesTo([mailbox, tagged, `${name}+again@${domain}`])).toHaveLength(3)
})

it("caps invite mail from every sender in a day, and the share itself still lands", async () => {
  const senders = [await stack.person("one"), await stack.person("two"), await stack.person("three")]
  const answers: unknown[] = []
  for (let index = 0; index < 9; index += 1)
    answers.push(await invite(senders[index % 3] as Person, stack.emailOf(`reader${String(index)}`)))
  expect(answers).toEqual(["sent", "sent", "sent", "sent", "sent", "sent", "sent", "held", "held"])
})

it("keeps only a deleted sender's last day of invite counts, with no address but the mailbox counted", async () => {
  await stack.admin.query("delete from deck.invite_mail")
  const leaving = await stack.person("leaving")
  const reader = stack.emailOf("kept-reader")
  expect(await invite(leaving, reader)).toBe("sent")
  await stack.admin.query(
    "insert into deck.invite_mail (owner, target, email, mailbox, sent_at) values ($1, 'deck:old', $2, $2, now() - interval '2 days'), ($1, 'deck:own', $1, $1, now())",
    [leaving.email, stack.emailOf("old-reader")],
  )
  await stack.post(accountRoutes.delete.path, { email: leaving.email }, leaving)
  const kept = await stack.admin.query<{ owner: string; target: string; email: string; mailbox: string }>(
    "select owner, target, email, mailbox from deck.invite_mail where $1 in (owner, email, mailbox) or mailbox = $2 or sent_at < now() - interval '1 day'",
    [leaving.email, reader],
  )
  expect(kept.rows).toEqual([{ owner: "", target: "", email: "", mailbox: reader }])
})

it("counts every spelling of one Gmail mailbox as that mailbox", () => {
  expect(new Set(["Ann.Lee+deck@googlemail.com", "annlee@gmail.com", "ANN.LEE@Gmail.com"].map(mailboxOf))).toEqual(
    new Set(["annlee@gmail.com"]),
  )
  expect(mailboxOf("ann+deck@example.com")).toBe("ann@example.com")
})

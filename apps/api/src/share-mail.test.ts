import type { Product } from "@airdesign/doom"
import { expect, it } from "vitest"

import { mailTeller } from "./doom/share-mail.js"
import type { Mail } from "./platform/mail.js"

async function templateMail(product: Product): Promise<Mail> {
  const sent: Mail[] = []
  const tell = mailTeller(async (mail) => void sent.push(mail), "http://localhost:3000")
  await tell.mail("friend@example.com", { kind: "template", id: "t1", by: "Ann", name: "Plan", product })
  return sent[0]!
}

it("says what a template makes in its invite mail", async () => {
  for (const [product, words] of [
    ["deck", "Open the template in AirDesign to use it for a new deck. Sign in with this email address to get access."],
    ["page", "Open the template in AirDesign to use it for a new page. Sign in with this email address to get access."],
  ] as const) {
    const mail = await templateMail(product)
    expect(mail.text).toContain(words)
    expect(mail.html).toContain(words)
  }
})

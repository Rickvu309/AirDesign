import { expect, it } from "vitest"

import { mailboxOf } from "./usage/mailbox.js"

it("folds what Gmail delivers to one mailbox: dots, a plus tag and googlemail.com", () => {
  for (const email of [
    "ann.lee@gmail.com",
    "annlee+deck@gmail.com",
    "a.n.n.l.e.e+1@googlemail.com",
    "AnnLee@Gmail.com",
  ])
    expect(mailboxOf(email)).toBe("annlee@gmail.com")
})

it("folds a plus tag at providers that deliver it to the same mailbox, and keeps their dots", () => {
  expect(mailboxOf("ann.lee+work@outlook.com")).toBe("ann.lee@outlook.com")
  expect(mailboxOf("ann+x@icloud.com")).toBe("ann@icloud.com")
  expect(mailboxOf("ann+x@proton.me")).toBe("ann@proton.me")
  expect(mailboxOf("ann.lee@outlook.com")).not.toBe(mailboxOf("annlee@outlook.com"))
})

it("keeps every other address whole, so two people at one company never merge", () => {
  expect(mailboxOf("ann+sales@example.com")).toBe("ann+sales@example.com")
  expect(mailboxOf("ann.lee@example.com")).toBe("ann.lee@example.com")
  expect(mailboxOf("ann@example.com")).not.toBe(mailboxOf("ann+sales@example.com"))
  expect(mailboxOf("+tag@gmail.com")).toBe("+tag@gmail.com")
})

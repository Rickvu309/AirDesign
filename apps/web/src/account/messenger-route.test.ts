import { expect, it } from "vitest"
import { messengerRoute } from "./messenger-route"

it.each([
  ["/", true],
  ["/all", true],
  ["/aira", true],
  ["/community", true],
  ["/u/ana-lee", true],
  ["/settings/usage", true],
  ["/s/deck-1", false],
  ["/t/template-1", false],
  ["/screens/s81-04-account-feedback-empty", false],
  ["/p/AAAAAAAAAAAAAAAAAAAAAA", false],
] as const)("starts the Messenger on %s: %s", (path, shown) => {
  expect(messengerRoute(path)).toBe(shown)
})

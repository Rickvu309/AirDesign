import { expect, it } from "vitest"
import { messengerRoute } from "./messenger-route"

it.each([
  ["/", false, true],
  ["/all", false, true],
  ["/aira", false, true],
  ["/settings/usage", false, true],
  ["/s/deck-1", false, true],
  ["/", true, true],
  ["/s/deck-1", true, false],
  ["/screens/s81-04-account-feedback-empty", false, false],
])("starts the Messenger on %s (phone %s): %s", (path, mobile, shown) => {
  expect(messengerRoute(path, mobile)).toBe(shown)
})

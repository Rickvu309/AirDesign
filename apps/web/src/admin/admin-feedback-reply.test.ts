import { expect, it } from "vitest"
import { replyLink } from "./admin-feedback-reply"

const at = "2026-12-22T07:12:00Z"
const bodyOf = (link: string) => new URL(link).searchParams.get("body") ?? ""

it("opens a mail to the sender with every line of their words quoted", () => {
  const link = replyLink({ email: "ana+deck@example.com", at, words: "Sai màu & cỡ?\n\n図表 #2" })
  expect(link.startsWith("mailto:ana%2Bdeck@example.com?subject=Your%20AirDesign%20feedback&body=")).toBe(true)
  expect(bodyOf(link)).toBe("\r\n\r\nOn 22 Dec you wrote:\r\n> Sai màu & cỡ?\r\n> \r\n> 図表 #2")
})

it.each([
  ["Latin", "word ".repeat(800)],
  ["Japanese", "図".repeat(4_000)],
  ["emoji", "😀".repeat(2_000)],
  ["one-letter lines", "a\n".repeat(2_000)],
])("keeps a link that mail apps accept for 4,000 letters of %s", (_, words) => {
  const link = replyLink({ email: "ana@example.com", at, words })
  expect(link.length).toBeLessThanOrEqual(1_800)
  expect(link.length).toBeGreaterThan(1_700)
  expect(bodyOf(link).endsWith("…")).toBe(true)
})

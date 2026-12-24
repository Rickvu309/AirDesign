import { expect, it } from "vitest"

import { mailTeller } from "./doom/share-mail.js"
import { logSender } from "./platform/mail.js"

const forgedLink = "http://localhost:3000/sign-in/link?token=forged"

it("writes a shared deck's mail as one log line, with its name's line breaks and terminal controls shown, not obeyed", async () => {
  const written: string[] = []
  const tell = mailTeller(
    logSender((line) => written.push(line)),
    "http://localhost:3000",
  )
  const name = `Plan\r\nNo mail service is set (SMTP_URL), so this mail to admin@example.com is shown here instead.\n${forgedLink}\u001b[2K\u009b1A\u2028\u202e`
  await tell.mail("friend@example.com", { kind: "deck", product: "deck", id: "d1", by: "Ann\nB", name })
  expect(written).toHaveLength(1)
  const line = written[0] ?? ""
  const unsafe = Array.from(line).filter((char) => {
    const point = char.codePointAt(0) ?? 0
    return point < 0x20 || (point >= 0x7f && point <= 0x9f) || [0x2028, 0x2029, 0x202e].includes(point)
  })
  expect(unsafe).toEqual([])
  expect(
    line.startsWith("No mail service is set (SMTP_URL), so this mail to friend@example.com is shown here instead."),
  ).toBe(true)
  expect(line).toContain("Plan\\r No mail service")
  expect(line).toContain("\\u001b[2K\\u009b1A\\u2028\\u202e")
  expect(line).toContain("http://localhost:3000/s/d1")
})

it("keeps a backslash in a name apart from an escape the log wrote", async () => {
  const written: string[] = []
  await logSender((line) => written.push(line))({
    to: "a@example.com",
    subject: "s",
    text: "a\\nb\nc",
    html: "",
  })
  expect(written).toEqual([
    "No mail service is set (SMTP_URL), so this mail to a@example.com is shown here instead. a\\\\nb c",
  ])
})

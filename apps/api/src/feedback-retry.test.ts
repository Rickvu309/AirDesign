import { feedbackRoute } from "@airdesign/catalog"
import { expect, it, vi } from "vitest"
import { DeckListen, openPool, type Mail } from "./index.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"

it("drains on startup, returns while Linear is blocked, then retries on a report and on the timer", async () => {
  const info = await postgresInfo()
  const session = openPool(info.session)
  const deck = openPool(info.deck)
  const listen = new DeckListen(info.listen)
  const email = "feedback-retry@example.com"
  const mails: Mail[] = []
  const calls: string[] = []
  let release = () => {}
  const blocked = new Promise<void>((resolve) => {
    release = resolve
  })
  let healthy = false
  await session.query("insert into session.account (email) values ($1)", [email])
  await session.query(
    "insert into session.feedback (email, text, sender, app_commit) values ($1, 'Old report', 'person', 'abc')",
    [email],
  )
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
  const api = await serve({
    session,
    deck,
    listen,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => {
      mails.push(mail)
    },
    forwardFeedback: async (report) => {
      calls.push(report.text)
      await blocked
      return healthy
    },
  })
  try {
    await expect.poll(() => calls).toEqual(["Old report"])
    const cookie = await signInByCode(api.base, mails, email)
    const sent = await ask(api.base, "POST", feedbackRoute.path, { text: "New report" }, cookie)
    expect(sent.json).toEqual({ ok: true })
    expect(calls).toEqual(["Old report"])
    release()
    await expect.poll(() => calls.filter((text) => text === "Old report").length).toBe(2)
    const pending = async () =>
      (
        await session.query(
          "select text from session.feedback where linear_issue is null and available_at <= now() order by text",
        )
      ).rows.map((row) => row.text)
    await expect.poll(pending).toEqual(["New report", "Old report"])
    healthy = true
    await vi.advanceTimersByTimeAsync(30_000)
    await expect
      .poll(async () => (await session.query("select id from session.feedback where linear_issue = id")).rowCount)
      .toBe(2)
  } finally {
    release()
    await api.close()
    vi.useRealTimers()
    await listen.close()
    await Promise.all([session.end(), deck.end()])
  }
})

import { adminCreditRoutes, adminRoutes, adminServiceRoute } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"
import { adminLoader } from "./admin-load"
import { sampleAira } from "./admin-aira-sample"
import {
  sampleCreditHistory,
  sampleOverview,
  samplePeople,
  samplePerson,
  samplePersonServices,
  sampleServices,
} from "./admin-sample"
import { sampleWaitlist } from "./admin-waitlist-sample"

function answering(body: unknown, status = 200) {
  const sent: { path: string; body: unknown; method: string | undefined }[] = []
  const send: typeof fetch = async (path, init) => {
    sent.push({ path: String(path), body: JSON.parse(String(init?.body)), method: init?.method })
    return Response.json(body, { status })
  }
  return { sent, load: adminLoader(send) }
}

describe("admin requests", () => {
  it("posts each view with the team switch and the period and reads its answer", async () => {
    const overview = answering(sampleOverview)
    expect(await overview.load.overview(true, 30)).toEqual(sampleOverview)
    const people = answering(samplePeople)
    expect(await people.load.people(false)).toEqual(samplePeople)
    const person = answering(samplePerson)
    expect(await person.load.person(true, "ana@example.com")).toEqual(samplePerson)
    const aira = answering(sampleAira)
    expect(await aira.load.aira(true, 90)).toEqual(sampleAira)
    const waitlist = answering(sampleWaitlist)
    expect(await waitlist.load.waitlist(true)).toEqual(sampleWaitlist)
    expect([...overview.sent, ...people.sent, ...person.sent, ...aira.sent, ...waitlist.sent]).toEqual([
      { path: adminRoutes.overview.path, body: { hideTeam: true, days: 30 }, method: "POST" },
      { path: adminRoutes.people.path, body: { hideTeam: false }, method: "POST" },
      { path: adminRoutes.person.path, body: { hideTeam: true, email: "ana@example.com" }, method: "POST" },
      { path: adminRoutes.aira.path, body: { hideTeam: true, days: 90 }, method: "POST" },
      { path: adminRoutes.waitlist.path, body: { hideTeam: true }, method: "POST" },
    ])
  })
  it("asks one service at a time and refuses another service's answer", async () => {
    const sentry = sampleServices.sentry.source
    const { sent, load } = answering(sentry)
    expect(await load.service("sentry", true, 30)).toEqual(sentry)
    const errors = samplePersonServices.sentry.source
    const theirs = answering(errors)
    expect(await theirs.load.personService("sentry", true, "ana@example.com")).toEqual(errors)
    expect(await load.service("github", true, 30)).toBeUndefined()
    expect([...sent, ...theirs.sent].map(({ path, body }) => [path, body])).toEqual([
      [adminServiceRoute.path, { service: "sentry", hideTeam: true, days: 30 }],
      [adminServiceRoute.path, { service: "github", hideTeam: true, days: 30 }],
      [adminServiceRoute.path, { service: "sentry", hideTeam: true, email: "ana@example.com" }],
    ])
  })
  it("answers nothing for a refusal, a missing page, a malformed answer or a lost connection", async () => {
    expect(await answering({ ok: false, refusal: "session" }, 401).load.overview(true, 30)).toBeUndefined()
    expect(await answering({}, 404).load.overview(true, 30)).toBeUndefined()
    expect(await answering(sampleOverview, 503).load.overview(true, 30)).toBeUndefined()
    expect(await answering({ ...sampleOverview, people: -1 }).load.overview(true, 30)).toBeUndefined()
    const lost = adminLoader(async () => {
      throw new TypeError("offline")
    })
    expect(await lost.people(true)).toBeUndefined()
  })
  it("posts an addition and a take back with their once keys and reads the new balance", async () => {
    const answer = { ok: true, credits: 1000, creditHistory: sampleCreditHistory }
    const { sent, load } = answering(answer)
    const ask = { email: "ana@example.com", cents: 1000, note: "Thanks", once: "a1" }
    expect(await load.addCredits(ask)).toEqual({ kind: "done", credits: 1000, creditHistory: sampleCreditHistory })
    await load.takeBack({ email: "ana@example.com", entry: "41", once: "b2" })
    expect(sent).toEqual([
      { path: adminCreditRoutes.add.path, body: ask, method: "POST" },
      {
        path: adminCreditRoutes.takeBack.path,
        body: { email: "ana@example.com", entry: "41", once: "b2" },
        method: "POST",
      },
    ])
  })
  it("tells a spent or missing entry apart from a failure", async () => {
    const take = { email: "ana@example.com", entry: "41", once: "c3" }
    expect(await answering({ ok: false, refusal: "spent" }, 409).load.takeBack(take)).toEqual({
      kind: "refused",
      refusal: "spent",
    })
    expect(await answering({ ok: false, refusal: "entry" }, 409).load.takeBack(take)).toEqual({
      kind: "refused",
      refusal: "entry",
    })
    expect(await answering({ ok: false, refusal: "field" }, 400).load.takeBack(take)).toEqual({ kind: "failed" })
    expect(await answering({ ok: true, credits: -1, creditHistory: [] }).load.takeBack(take)).toEqual({
      kind: "failed",
    })
    const lost = adminLoader(async () => {
      throw new TypeError("offline")
    })
    expect(await lost.takeBack(take)).toEqual({ kind: "failed" })
  })
  it("makes a fresh once key the server accepts from each pair of draws", () => {
    const draws = [0.5, 0.25, 0.125, 0.75]
    const load = adminLoader(fetch, () => draws.shift() ?? 0)
    const keys = [load.once(), load.once()]
    expect(keys).toEqual(["i0000000009000000000", "4i00000000r000000000"])
    for (const key of keys) expect(key).toMatch(/^[A-Za-z0-9_-]{1,80}$/)
  })
})

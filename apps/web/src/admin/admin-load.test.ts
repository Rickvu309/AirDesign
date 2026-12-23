import { adminRoutes } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"
import { adminLoader } from "./admin-load"
import { sampleOverview, samplePeople, samplePerson } from "./admin-sample"

function answering(body: unknown, status = 200) {
  const sent: { path: string; body: unknown; method: string | undefined }[] = []
  const send: typeof fetch = async (path, init) => {
    sent.push({ path: String(path), body: JSON.parse(String(init?.body)), method: init?.method })
    return Response.json(body, { status })
  }
  return { sent, load: adminLoader(send) }
}

describe("admin requests", () => {
  it("posts each view with the team switch and reads its answer", async () => {
    const overview = answering(sampleOverview)
    expect(await overview.load.overview(true)).toEqual(sampleOverview)
    const people = answering(samplePeople)
    expect(await people.load.people(false)).toEqual(samplePeople)
    const person = answering(samplePerson)
    expect(await person.load.person(true, "ana@example.com")).toEqual(samplePerson)
    expect([...overview.sent, ...people.sent, ...person.sent]).toEqual([
      { path: adminRoutes.overview.path, body: { hideTeam: true }, method: "POST" },
      { path: adminRoutes.people.path, body: { hideTeam: false }, method: "POST" },
      { path: adminRoutes.person.path, body: { hideTeam: true, email: "ana@example.com" }, method: "POST" },
    ])
  })
  it("answers nothing for a refusal, a missing page, a malformed answer or a lost connection", async () => {
    expect(await answering({ ok: false, refusal: "session" }, 401).load.overview(true)).toBeUndefined()
    expect(await answering({}, 404).load.overview(true)).toBeUndefined()
    expect(await answering(sampleOverview, 503).load.overview(true)).toBeUndefined()
    expect(await answering({ ...sampleOverview, people: -1 }).load.overview(true)).toBeUndefined()
    const lost = adminLoader(async () => {
      throw new TypeError("offline")
    })
    expect(await lost.people(true)).toBeUndefined()
  })
})

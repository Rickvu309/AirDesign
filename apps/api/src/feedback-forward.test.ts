import { beforeAll, afterAll, expect, it } from "vitest"
import { openPool } from "./index.js"
import { forwardFeedback, linearFeedback } from "./account/linear-feedback.js"
import { postgresInfo } from "./testing/harness.js"

const env = {
  LINEAR_API_KEY: "test",
  LINEAR_TEAM_ID: "air",
  LINEAR_TRIAGE_STATE_ID: "triage",
  LINEAR_FEEDBACK_LABEL_ID: "feedback",
  LINEAR_AGENT_LABEL_ID: "agent",
}
let db: ReturnType<typeof openPool>
beforeAll(async () => {
  db = openPool((await postgresInfo()).session)
})
afterAll(async () => {
  await db.end()
})

it("retries pending reports across two workers and reconciles a lost issue-create reply", async () => {
  const email = "forward@example.com"
  await db.query("insert into session.account (email) values ($1)", [email])
  const {
    rows: [report],
  } = await db.query<{ id: string }>(
    "insert into session.feedback (email,text,sender,deck,page,app_commit) values ($1,'A blocked export\nFull report','agent','d1','editor','abc123') returning id",
    [email],
  )
  if (!report) throw Error("Missing report")
  let down = true
  const issues = new Set<string>()
  let creates = 0
  const send = linearFeedback(env, async (url, init) => {
    expect(String(url)).toBe("https://api.linear.app/graphql")
    if (down) return new Response(null, { status: 503 })
    const { query, variables } = JSON.parse(String(init?.body))
    if (query.includes("issueCreate")) {
      creates++
      expect(variables.input).toMatchObject({
        id: report.id,
        title: "A blocked export",
        teamId: "air",
        stateId: "triage",
        labelIds: ["feedback", "agent"],
      })
      for (const part of ["Full report", email, "d1", "editor", "abc123", "agent"])
        expect(variables.input.description).toContain(part)
      issues.add(variables.input.id)
      throw new Error("Lost reply")
    }
    expect(variables.id).toBe(report.id)
    return Response.json({ data: { issue: issues.has(report.id) ? { id: report.id } : null } })
  })
  expect(linearFeedback({})).toBeUndefined()
  if (!send) throw Error("Missing sender")
  const stored = async () =>
    (await db.query("select linear_issue from session.feedback where id=$1", [report.id])).rows[0]?.linear_issue
  await forwardFeedback(db, send)
  expect(await stored()).toBeNull()
  down = false
  await Promise.all([forwardFeedback(db, send), forwardFeedback(db, send)])
  await forwardFeedback(db, send)
  expect(await stored()).toBe(report.id)
  expect(creates).toBe(1)
})

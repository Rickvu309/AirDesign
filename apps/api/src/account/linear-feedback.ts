import type { Sql } from "../platform/pool.js"

type Report = {
  id: string
  email: string
  text: string
  sender: "person" | "agent"
  deck: string | null
  page: string | null
  app_commit: string
}

export type FeedbackSender = (report: Report) => Promise<boolean>

const createIssue =
  "mutation Feedback($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { id } } }"
const findIssue = "query FeedbackIssue($id: String!) { issue(id: $id) { id } }"

export function linearFeedback(
  env: Readonly<Record<string, string | undefined>>,
  send = fetch,
): FeedbackSender | undefined {
  const {
    LINEAR_API_KEY: key,
    LINEAR_TEAM_ID: teamId,
    LINEAR_TRIAGE_STATE_ID: stateId,
    LINEAR_FEEDBACK_LABEL_ID: feedback,
    LINEAR_AGENT_LABEL_ID: agent,
  } = env
  if (!key || !teamId || !stateId || !feedback || !agent) return undefined
  const request = async (query: string, variables: Record<string, unknown>) => {
    const reply = await send("https://api.linear.app/graphql", {
      method: "POST",
      headers: { authorization: key, "content-type": "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(5_000),
    })
    if (!reply.ok) return undefined
    const body = (await reply.json()) as {
      errors?: unknown[]
      data?: { issueCreate?: { success?: boolean; issue?: { id?: string } }; issue?: { id?: string } }
    }
    return body?.errors?.length ? undefined : body?.data
  }
  return async (report) => {
    const input = {
      id: report.id,
      teamId,
      stateId,
      labelIds: report.sender === "agent" ? [feedback, agent] : [feedback],
      title: Array.from(report.text.split(/[\r\n]/, 1)[0] ?? "")
        .slice(0, 100)
        .join(""),
      description: [
        report.text,
        "",
        `Email: ${report.email}`,
        `Deck: ${report.deck ?? "—"}`,
        `Page: ${report.page ?? "—"}`,
        `Commit: ${report.app_commit}`,
        `From: ${report.sender}`,
      ].join("\n"),
    }
    const created = await request(createIssue, { input }).catch(() => undefined)
    if (created?.issueCreate?.success && created.issueCreate.issue?.id === report.id) return true
    const existing = await request(findIssue, { id: report.id }).catch(() => undefined)
    return existing?.issue?.id === report.id
  }
}

export async function forwardFeedback(db: Sql, send: FeedbackSender): Promise<void> {
  const {
    rows: [start],
  } = await db.query<{ cutoff: string }>("select clock_timestamp()::text as cutoff")
  if (!start) return
  for (;;) {
    const {
      rows: [report],
    } = await db.query<Report & { lease: string }>(
      `with pending as (
         select id from session.feedback where linear_issue is null and available_at <= $1
         order by available_at, id limit 1 for update skip locked
       )
       update session.feedback f set available_at = clock_timestamp() + interval '1 minute'
       from pending where f.id = pending.id returning f.*, f.available_at::text as lease`,
      [start.cutoff],
    )
    if (!report) return
    const sent = await send(report)
    await db.query(
      `update session.feedback set linear_issue = case when $3 then id end, available_at = clock_timestamp()
       where id = $1 and available_at = $2 and linear_issue is null`,
      [report.id, report.lease, sent],
    )
    if (!sent) console.error("Linear feedback delivery pending", report.id)
  }
}

import { feedbackRoute, type Feedback, type FeedbackResult } from "@airdesign/catalog"
import { withAddress } from "./account.js"
import { sessionBody, type AccountHttp, type AccountVisit } from "./account-route.js"
import { forwardFeedback, type FeedbackSender } from "./linear-feedback.js"
import type { Sql } from "../platform/pool.js"
import type { Track } from "../signals/signals.js"

export class FeedbackReports {
  private running = false
  private requested = false

  private readonly options: { db: Sql; commit: string; now: () => number; track: Track; send?: FeedbackSender }

  constructor(options: FeedbackReports["options"]) {
    this.options = options
  }

  async save(email: string, body: Feedback, from: "person" | "agent", once?: string): Promise<FeedbackResult> {
    const result = await withAddress(this.options.db, email, async (client) => {
      if (once !== undefined) {
        const saved = await client.query("select 1 from session.feedback where email = $1 and agent_once = $2", [
          email,
          once,
        ])
        if (saved.rowCount) return "replayed"
      }
      const at = new Date(this.options.now())
      const {
        rows: [limit],
      } = await client.query<{ retry: Date }>(
        `select min(at) + interval '24 hours' as retry from session.feedback
         where email = $1 and at > $2::timestamptz - interval '24 hours' having count(*) >= 20`,
        [email, at],
      )
      if (limit) {
        const retryAt = limit.retry.toISOString()
        return {
          ok: false,
          refusal: "limit",
          retryAt,
          note: `You can send feedback again on ${retryAt.slice(0, 10)} at ${retryAt.slice(11, 19)} UTC.`,
        } as const
      }
      await client.query(
        `insert into session.feedback (email,text,sender,deck,page,app_commit,at,agent_once) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [email, body.text, from, body.deck, body.page, this.options.commit, at, once],
      )
      return "saved"
    })
    if (typeof result !== "string") return result
    if (result === "saved") this.options.track(email, { event: "feedback_sent", properties: { from } })
    this.retry()
    return { ok: true }
  }

  retry(): void {
    if (!this.options.send) return
    this.requested = true
    if (this.running) return
    this.running = true
    void this.drain(this.options.send)
  }

  private async drain(send: FeedbackSender): Promise<void> {
    try {
      while (this.requested) {
        this.requested = false
        await forwardFeedback(this.options.db, send)
      }
    } catch {
      console.error("Feedback retry failed")
    } finally {
      this.running = false
    }
  }
}

type FeedbackVisit = AccountVisit & { options: { reports: FeedbackReports } }

export function feedbackHttp<Visit extends FeedbackVisit>(http: AccountHttp<Visit>) {
  return {
    method: feedbackRoute.method,
    path: feedbackRoute.path,
    serve: async (visit: Visit) => {
      const session = await sessionBody(http, visit)
      if (!session) return
      const body = feedbackRoute.read(http.parsedJson(session.body))
      if (!body.ok || visit.req.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
        http.sendJson(visit.res, 400, { ok: false, refusal: "field" })
        return
      }
      const result = await visit.options.reports.save(session.email, body, "person")
      http.sendJson(visit.res, result.ok ? 200 : 429, result)
    },
  }
}

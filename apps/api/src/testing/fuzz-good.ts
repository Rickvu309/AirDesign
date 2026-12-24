export type Good = {
  readonly method?: "GET"
  readonly shape: "json" | "form" | "query" | "none"
  readonly fields?: unknown
  readonly headers?: readonly string[]
  readonly answers: number
  readonly says?: string
}

export const plainGoods: Readonly<Record<string, readonly Good[]>> = {
  "GET /health": [{ shape: "none", answers: 200 }],
  "GET /version": [{ shape: "none", answers: 200 }],
  "GET /front": [{ shape: "none", answers: 200, says: "frontVouched" }],
  "any /files": [{ method: "GET", shape: "none", answers: 403, says: "wrong or has expired" }],
  "POST /waitlist/join": [{ shape: "json", answers: 200, fields: { email: "good@example.com" } }],
  "POST /waitlist/leave": [{ shape: "json", answers: 200, fields: { token: "t".repeat(43) } }],
  "POST /admin/data/overview": [{ shape: "none", answers: 404 }],
  "POST /admin/data/people": [{ shape: "none", answers: 404 }],
  "POST /admin/data/agents": [{ shape: "none", answers: 404 }],
  "POST /admin/data/person": [{ shape: "none", answers: 404 }],
  "POST /admin/data/aira": [{ shape: "none", answers: 404 }],
  "POST /admin/data/storage": [{ shape: "none", answers: 404 }],
  "POST /admin/data/service": [{ shape: "none", answers: 404 }],
  "POST /admin/data/waitlist": [{ shape: "none", answers: 404 }],
  "POST /admin/data/feedback": [{ shape: "none", answers: 404 }],
  "POST /admin/data/handle-feedback": [{ shape: "none", answers: 404 }],
  "POST /admin/data/health": [{ shape: "none", answers: 404 }],
  "POST /admin/data/add-credits": [{ shape: "none", answers: 404 }],
  "POST /admin/data/take-back": [{ shape: "none", answers: 404 }],
  "POST /admin/data/changes": [{ shape: "none", answers: 404 }],
}

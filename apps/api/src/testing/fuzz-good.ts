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
}

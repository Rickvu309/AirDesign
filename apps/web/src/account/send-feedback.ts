import { feedbackRoute } from "@airdesign/catalog"

export type FeedbackSource = { readonly page: "home" } | { readonly page: "editor"; readonly deck: string }

export type FeedbackAnswer = { kind: "sent" } | { kind: "failed" } | { kind: "limit"; retryAt: Date }

export const feedbackTextLimit = feedbackRoute.read.input.shape.text.maxLength ?? undefined

const failed: FeedbackAnswer = { kind: "failed" }

export async function sendFeedback(
  draft: FeedbackSource & { text: string },
  send: typeof fetch = fetch,
): Promise<FeedbackAnswer> {
  const parsed = feedbackRoute.read(draft)
  if (!parsed.ok) return failed
  const { text, page, deck } = parsed
  try {
    const response = await send(feedbackRoute.path, {
      method: feedbackRoute.method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, page, deck }),
    })
    const body: unknown = await response.json()
    if (typeof body !== "object" || body === null || !("ok" in body)) return failed
    if (response.ok && body.ok === true) return { kind: "sent" }
    if (
      response.status === 429 &&
      body.ok === false &&
      "refusal" in body &&
      body.refusal === "limit" &&
      "retryAt" in body &&
      typeof body.retryAt === "string"
    ) {
      const retryAt = new Date(body.retryAt)
      if (Number.isFinite(retryAt.getTime())) return { kind: "limit", retryAt }
    }
    return failed
  } catch {
    return failed
  }
}

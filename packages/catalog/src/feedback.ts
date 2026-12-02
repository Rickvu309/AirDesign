import * as z from "zod/v4"
import { storableText } from "./storable-text.js"
import { deckInput, inputRefusal, readInput } from "./wire.js"

export const feedbackTextLimit = 4_000
const fields = { text: z.string().trim().min(1).max(feedbackTextLimit).refine(storableText) }
export const readFeedbackText = readInput(z.strictObject(fields), inputRefusal)

const request = z.strictObject({
  ...fields,
  deck: deckInput.exactOptional(),
  page: z.enum(["home", "editor"]).exactOptional(),
})
export type Feedback = z.infer<typeof request>
export type FeedbackResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly refusal: "limit"; readonly note: string; readonly retryAt: string }

export const feedbackRoute = { method: "POST", path: "/feedback", read: readInput(request, inputRefusal) } as const

import * as z from "zod/v4"
import { adminDataPaths } from "./admin-paths.js"
import { fieldRefusal } from "./wire.js"

export const feedbackId = () => z.string().regex(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)

function build() {
  const at = z.iso.datetime()
  const total = z.number().int().nonnegative()
  const handled = z.strictObject({ at, by: z.string().max(254) }).nullable()
  const item = z.strictObject({
    id: feedbackId(),
    at,
    email: z.string().max(254),
    name: z.string().max(200),
    words: z.string().max(4_000),
    from: z.enum(["person", "agent"]),
    page: z.enum(["home", "editor"]).nullable(),
    version: z.string().max(120),
    issue: z.string().max(200).nullable(),
    handled,
  })
  const list = z.strictObject({ total, items: z.array(item).max(200) })
  return {
    item,
    feedback: z.strictObject({ hidden: total, open: list, handled: list }),
    ask: z.strictObject({ id: feedbackId(), handled: z.boolean(), once: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/) }),
    answer: z.union([
      z.strictObject({ ok: z.literal(true), handled }),
      z.strictObject({ ok: z.literal(false), refusal: z.literal("gone") }),
    ]),
  }
}

let built: ReturnType<typeof build> | undefined
const shapes = () => (built ??= build())
type Shapes = ReturnType<typeof build>

export const adminFeedbackItem = () => shapes().item

export type AdminFeedbackItem = z.infer<Shapes["item"]>
export type AdminFeedback = z.infer<Shapes["feedback"]>
export type AdminFeedbackAnswer = z.infer<Shapes["answer"]>

export function readAdminFeedback(raw: unknown): AdminFeedback | undefined {
  return shapes().feedback.safeParse(raw).data
}

export function readAdminFeedbackAnswer(raw: unknown): AdminFeedbackAnswer | undefined {
  return shapes().answer.safeParse(raw).data
}

export const adminFeedbackChange = {
  path: adminDataPaths.handleFeedback,
  method: "POST",
  read: (raw: unknown) => {
    const parsed = shapes().ask.safeParse(raw)
    return parsed.success ? { ok: true as const, ...parsed.data } : fieldRefusal
  },
} as const

import { readNodeId } from "@airdesign/doom"
import * as z from "zod/v4"

import { modelTool } from "./model-tool.js"

const words = (max: number) => z.string().trim().min(1).max(max)
const key = words(32)
const slide = z.string().refine((value) => readNodeId(value) !== undefined)
const reason = words(500)
const brief = z.strictObject({
  audience: words(160),
  answer: words(500),
  style: words(160),
  sources: words(2_000).optional(),
})
const row = z.strictObject({
  key,
  job: words(120),
  title: words(240),
  evidence: words(600).optional(),
  block: words(120).optional(),
})
const rows = <T extends typeof row | typeof runRow>(schema: T) =>
  z
    .array(schema)
    .min(1)
    .max(40)
    .refine((given) => new Set(given.map((item) => item.key)).size === given.length, "Use each row key once.")
    .readonly()

const runRow = row
  .extend({
    slide: slide.optional(),
    state: z.enum(["planned", "checking", "done", "left"]),
    attempts: z.number().int().nonnegative(),
    problems: z.array(z.string()).readonly().optional(),
    looked: z.boolean(),
    reason: reason.optional(),
  })
  .readonly()
const run = z.strictObject({ brief: brief.readonly(), rows: rows(runRow) }).readonly()
const reviewPlan = z.strictObject({
  brief: brief.readonly(),
  rows: z
    .array(row.pick({ key: true, title: true }))
    .min(1)
    .max(40)
    .readonly(),
})
const plan = z.strictObject({ brief, rows: rows(row) })
const check = z.strictObject({ check: key, slide })
const leave = z.strictObject({ leave: key, reason })
const input = z.union([plan, check, leave])
export const airaPlanTool = modelTool(
  "airdesign_plan",
  "Send exactly one form: {brief, rows} to plan or revise 1 to 40 slides, {check, slide} to check a row key against its slide node ID, or {leave, reason} to leave an unfinished row. Keep row keys stable and done rows in place. Checks return measured problems and a screenshot when a painter is open.",
  () => {
    const { $schema: _schema, ...inputSchema } = z.toJSONSchema(
      z.strictObject({ ...plan.shape, ...check.shape, ...leave.shape }).partial(),
      { io: "input" },
    )
    return inputSchema
  },
)

export type Run = z.infer<typeof run>
export type RunRow = z.infer<typeof runRow>
export type RunRowState = RunRow["state"]

export function readAiraPlan(raw: unknown) {
  return input.safeParse(raw).data
}

export function readAiraRun(raw: unknown): Run | undefined {
  return run.safeParse(raw).data
}

export type ReviewPlan = z.infer<typeof reviewPlan>

export function readReviewPlan(raw: unknown): ReviewPlan | undefined {
  const parsed = reviewPlan.safeParse(raw).data
  return parsed !== undefined && new Set(parsed.rows.map(({ key }) => key)).size === parsed.rows.length
    ? parsed
    : undefined
}

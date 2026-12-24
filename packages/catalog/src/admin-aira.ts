import * as z from "zod/v4"
import { adminDefaultPeriod, adminPeriods } from "./admin-period.js"
import { fieldRefusal } from "./wire.js"

function build() {
  const count = z.number().int().nonnegative()
  const nanodollars = count
  const milliseconds = count
  const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  const model = z.string().max(120).nullable()
  const speed = z.strictObject({ typical: milliseconds, slow: milliseconds }).nullable()
  const turns = { finished: count, failed: count, stopped: count, open: count }
  return {
    ask: z.strictObject({ hideTeam: z.boolean(), days: z.literal(adminPeriods).default(adminDefaultPeriod) }),
    answer: z.strictObject({
      at: z.iso.datetime(),
      days: z.literal(adminPeriods),
      from: day,
      to: day,
      cost: z.strictObject({ shown: nanodollars, team: nanodollars }),
      turns: z.strictObject(turns),
      speed,
      people: z.strictObject({ used: count, reachedAllowance: count, allowance: nanodollars }),
      month: z.strictObject({
        month: z.string().regex(/^\d{4}-\d{2}$/),
        shown: nanodollars,
        team: nanodollars,
        estimate: nanodollars.nullable(),
      }),
      models: z.array(z.strictObject({ model, cost: nanodollars, ...turns, speed })).max(100),
      daily: z
        .array(z.strictObject({ day, costs: z.array(z.strictObject({ model, cost: nanodollars })).max(100) }))
        .max(Math.max(...adminPeriods)),
      costliest: z
        .array(
          z.strictObject({
            email: z.string().max(254),
            name: z.string().max(200),
            team: z.boolean(),
            cost: nanodollars,
            ...turns,
          }),
        )
        .max(10),
      hidden: count,
    }),
  }
}

let built: ReturnType<typeof build> | undefined
const shapes = () => (built ??= build())

export type AdminAira = z.infer<ReturnType<typeof build>["answer"]>

export function readAdminAira(raw: unknown): AdminAira | undefined {
  const parsed = shapes().answer.safeParse(raw)
  return parsed.success ? parsed.data : undefined
}

export function readAdminAiraAsk(raw: unknown) {
  const parsed = shapes().ask.safeParse(raw)
  return parsed.success ? { ok: true as const, ...parsed.data } : fieldRefusal
}

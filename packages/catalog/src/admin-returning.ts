import * as z from "zod/v4"

export const adminReturnWeeks = 8

function build() {
  const count = z.number().int().nonnegative()
  const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  const week = z
    .number()
    .int()
    .min(0)
    .max(adminReturnWeeks - 1)
  const row = z.strictObject({
    from: day,
    people: count.min(1),
    back: z.array(count).min(1).max(adminReturnWeeks),
    who: z
      .array(
        z.strictObject({
          email: z.string().max(254),
          name: z.string().max(200),
          weeks: z.array(week).max(adminReturnWeeks),
        }),
      )
      .max(50),
  })
  const share = z.strictObject({ people: count, back: count })
  const shares = z.array(share).max(adminReturnWeeks)
  return z.strictObject({
    weeks: z.array(row).max(adminReturnWeeks),
    agentSplit: z.strictObject({ connected: shares, none: shares }),
    earlier: count,
    undated: count,
  })
}

let built: ReturnType<typeof build> | undefined
export const adminReturning = () => (built ??= build())

export type AdminReturning = z.infer<ReturnType<typeof build>>
export type AdminReturnRow = AdminReturning["weeks"][number]

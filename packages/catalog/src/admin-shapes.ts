import * as z from "zod/v4"
import { adminPeriods } from "./admin-period.js"

export function adminPeriodShape() {
  const when = z.iso.datetime()
  return z.strictObject({
    days: z.literal(adminPeriods),
    from: when,
    before: z.strictObject({ from: when, to: when }),
  })
}

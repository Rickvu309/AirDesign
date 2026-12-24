import * as z from "zod/v4"

export const adminWaitlists = ["pro", "credits"] as const

function build() {
  const waiting = z.strictObject({ list: z.enum(adminWaitlists), joined: z.iso.datetime().nullable() })
  const lists = z.array(waiting).max(adminWaitlists.length)
  const row = z.strictObject({
    email: z.string().max(254),
    account: z.strictObject({ name: z.string().max(200) }).nullable(),
    team: z.boolean(),
    lists: lists.min(1),
  })
  return {
    waiting,
    lists,
    row,
    waitlist: z.strictObject({ waiting: z.array(row).max(5_000), hidden: z.number().int().nonnegative() }),
  }
}

let built: ReturnType<typeof build> | undefined
const shapes = () => (built ??= build())
type Shapes = ReturnType<typeof build>

export type AdminWaiting = z.infer<Shapes["waiting"]>
export type AdminWaitingRow = z.infer<Shapes["row"]>
export type AdminWaitlist = z.infer<Shapes["waitlist"]>

export const adminWaitingLists = () => shapes().lists

export function readAdminWaitlist(raw: unknown): AdminWaitlist | undefined {
  const parsed = shapes().waitlist.safeParse(raw)
  return parsed.success ? parsed.data : undefined
}

import * as z from "zod/v4"

function build() {
  const total = z.number().int().nonnegative()
  const shared = {
    id: z.string().max(40),
    at: z.iso.datetime(),
    by: z.string().max(254),
    agent: z.boolean().nullable(),
    email: z.string().max(254),
    name: z.string().max(200),
  }
  const change = z.union([
    z.strictObject({
      ...shared,
      kind: z.enum(["credits added", "credits taken back"]),
      cents: z.number().int().positive(),
      note: z.string().max(140).nullable(),
    }),
    z.strictObject({
      ...shared,
      kind: z.enum(["feedback handled", "feedback reopened"]),
      words: z.string().max(200),
    }),
  ])
  return z.strictObject({ total, items: z.array(change).max(200) })
}

let built: ReturnType<typeof build> | undefined

export type AdminChanges = z.infer<ReturnType<typeof build>>
export type AdminChange = AdminChanges["items"][number]

export function readAdminChanges(raw: unknown): AdminChanges | undefined {
  built ??= build()
  return built.safeParse(raw).data
}

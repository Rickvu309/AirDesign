import * as z from "zod/v4"

const adminReasons = ["refused", "slow", "limited", "unexpected", "down"] as const
export type AdminReason = (typeof adminReasons)[number]

export type AdminSource<Data> =
  | { readonly state: "off"; readonly settings: string[] }
  | { readonly state: "unreachable"; readonly reason: AdminReason; readonly worked: string | null }
  | { readonly state: "live"; readonly data: Data; readonly link?: string | undefined }

export function adminLink() {
  return z
    .string()
    .max(2_000)
    .regex(/^https:\/\//)
}

export function adminSource<Shape extends z.ZodType>(data: Shape) {
  return z.union([
    z.strictObject({ state: z.literal("off"), settings: z.array(z.string().max(80)).max(8) }),
    z.strictObject({
      state: z.literal("unreachable"),
      reason: z.enum(adminReasons),
      worked: z.iso.datetime().nullable(),
    }),
    z.strictObject({ state: z.literal("live"), data, link: adminLink().optional() }),
  ])
}

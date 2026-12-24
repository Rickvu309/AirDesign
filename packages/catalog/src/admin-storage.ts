import * as z from "zod/v4"
import { adminDataPaths } from "./admin-paths.js"
import { adminSource } from "./admin-source.js"
import { fieldRefusal } from "./wire.js"

function build() {
  const when = z.iso.datetime()
  const count = z.number().int().nonnegative()
  const held = z.strictObject({ rows: count, bytes: count })
  const files = z.strictObject({ files: count, bytes: count })
  return {
    ask: z.strictObject({ hideTeam: z.boolean() }),
    answer: z.strictObject({
      at: when,
      took: count,
      database: count,
      tables: z.array(z.strictObject({ name: z.string().max(130), rows: count, bytes: count })).max(500),
      history: held.extend({ past: held }),
      pictures: z.strictObject({ layers: held, history: held }),
      originals: files.extend({ unused: files }),
      people: z
        .array(
          z.strictObject({
            email: z.string().max(254),
            name: z.string().max(200),
            team: z.boolean(),
            bytes: count,
          }),
        )
        .max(20),
    }),
    signals: adminSource(
      z.strictObject({
        at: when,
        readings: z
          .array(z.strictObject({ at: when, database: count, edits: count, layers: count, originals: count }))
          .max(40),
        events: z.strictObject({
          days: count,
          total: count,
          free: count,
          names: z.array(z.strictObject({ name: z.string().max(200), count })).max(12),
        }),
      }),
    ),
  }
}

let built: ReturnType<typeof build> | undefined
const shapes = () => (built ??= build())
type Shapes = ReturnType<typeof build>

export type AdminStorage = z.infer<Shapes["answer"]>
export type AdminStorageSignals = z.infer<Shapes["signals"]>
export type AdminStorageData = Extract<AdminStorageSignals, { state: "live" }>["data"]
export type AdminStorageAnswer = AdminStorage & { readonly posthog: AdminStorageSignals }

export function readAdminStorage(raw: unknown): AdminStorage | undefined {
  const parsed = shapes().answer.safeParse(raw)
  return parsed.success ? parsed.data : undefined
}

export function readStorageSignals(raw: unknown): AdminStorageSignals | undefined {
  const parsed = shapes().signals.safeParse(raw)
  return parsed.success ? parsed.data : undefined
}

function readAdminStorageAsk(raw: unknown) {
  const parsed = shapes().ask.safeParse(raw)
  return parsed.success ? { ok: true as const, ...parsed.data } : fieldRefusal
}

export const adminStorageRoute = { path: adminDataPaths.storage, method: "POST", read: readAdminStorageAsk } as const

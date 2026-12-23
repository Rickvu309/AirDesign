import * as z from "zod/v4"
import { adminDataPaths } from "./admin-paths.js"
import { mostAddedCents, noteLength, resetCents } from "./credits-routes.js"
import { storableText } from "./storable-text.js"
import { emailInput, fieldRefusal } from "./wire.js"

function build() {
  const id = z.string().regex(/^[0-9]{1,19}$/)
  const at = z.iso.datetime()
  const by = z.string().max(254)
  const added = z.number().int().min(1).max(mostAddedCents)
  const note = z.string().max(noteLength).refine(storableText)
  const once = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/)
  const entry = z.union([
    z.strictObject({ id, at, kind: z.literal("reset"), cents: z.literal(-resetCents) }),
    z.strictObject({
      id,
      at,
      kind: z.literal("added"),
      cents: added,
      note: note.optional(),
      by,
      left: z.number().int().nonnegative(),
    }),
    z.strictObject({ id, at, kind: z.literal("taken back"), cents: z.number().int().negative(), by, entry: id }),
  ])
  const history = z.array(entry).max(100)
  return {
    history,
    answer: z.strictObject({ ok: z.literal(true), credits: z.number().int().nonnegative(), creditHistory: history }),
    add: z.strictObject({ email: emailInput, cents: added, note: note.exactOptional(), once }),
    takeBack: z.strictObject({ email: emailInput, entry: id, once }),
  }
}

let built: ReturnType<typeof build> | undefined
const shapes = () => (built ??= build())

export const adminCreditHistory = () => shapes().history

export type AdminCreditEntry = z.infer<ReturnType<typeof build>["history"]>[number]
export type AdminCredits = { readonly credits: number; readonly creditHistory: AdminCreditEntry[] }
type AdminCreditRefusal = "cents" | "note" | "entry" | "spent"
export type AdminCreditAnswer =
  | ({ readonly ok: true } & AdminCredits)
  | { readonly ok: false; readonly refusal: AdminCreditRefusal }

export function readAdminCredits(raw: unknown): AdminCredits | undefined {
  const parsed = shapes().answer.safeParse(raw)
  return parsed.success ? { credits: parsed.data.credits, creditHistory: parsed.data.creditHistory } : undefined
}

function readAdminAddCredits(raw: unknown) {
  const parsed = shapes().add.safeParse(raw)
  return parsed.success ? { ok: true as const, ...parsed.data } : fieldRefusal
}

function readAdminTakeBack(raw: unknown) {
  const parsed = shapes().takeBack.safeParse(raw)
  return parsed.success ? { ok: true as const, ...parsed.data } : fieldRefusal
}

export const adminCreditRoutes = {
  add: { path: adminDataPaths.addCredits, method: "POST", read: readAdminAddCredits },
  takeBack: { path: adminDataPaths.takeBack, method: "POST", read: readAdminTakeBack },
} as const

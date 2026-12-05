import * as z from "zod/v4"

import { deckRoles } from "./share-wire.js"
import { deckInput, inputRefusal, readInput } from "./wire.js"

export type ShareGate =
  | { readonly ok: true; readonly name: string; readonly owner: string | null; readonly role: "can-view" | "can-edit" }
  | { readonly ok: false; readonly refusal: "deck" }

const gate = z.object({ ok: z.literal(true), name: z.string(), owner: z.string().nullable(), role: z.enum(deckRoles) })

export const shareGateRoute = {
  path: "/decks/share/gate",
  read: readInput(z.strictObject({ deck: deckInput }), inputRefusal),
  result: (raw: unknown): ShareGate | undefined => {
    const read = gate.safeParse(raw)
    if (read.success) return read.data
    return z.object({ ok: z.literal(false), refusal: z.literal("deck") }).safeParse(raw).success
      ? { ok: false, refusal: "deck" }
      : undefined
  },
} as const

export function shareGatePath(deck: string): string {
  return `${shareGateRoute.path}?deck=${encodeURIComponent(deck)}`
}

import { formatHeaders, guestFoldPath, guestRoutes } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"

export type GuestDeck =
  | {
      readonly ok: true
      readonly name: string
      readonly owner: string | null
      readonly role: "can-view" | "can-edit"
      readonly view: doom.Doom
    }
  | { readonly ok: false; readonly newer?: true; readonly large?: true }

export async function readGuestDeck(deck: string, send: typeof fetch = fetch): Promise<GuestDeck | undefined> {
  try {
    const response = await send(guestFoldPath(deck), { headers: { accept: "application/json", ...formatHeaders } })
    const answer = guestRoutes.fold.result(await response.json())
    if (!answer.ok && answer.refusal === "newer") return { ok: false, newer: true }
    if (!answer.ok && answer.refusal === "large") return { ok: false, large: true }
    if (!answer.ok) return response.status === 404 && answer.refusal === "deck" ? { ok: false } : undefined
    return { ok: true, name: answer.name, owner: answer.owner, role: answer.role, view: answer.fold }
  } catch {
    return undefined
  }
}

import { guestFoldPath, guestRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

export type GuestDeck =
  | {
      readonly ok: true
      readonly name: string
      readonly owner: string | null
      readonly role: "can-view" | "can-edit"
      readonly view: doom.Doom
    }
  | { readonly ok: false }

export async function readGuestDeck(deck: string, send: typeof fetch = fetch): Promise<GuestDeck | undefined> {
  try {
    const response = await send(guestFoldPath(deck), { headers: { accept: "application/json" } })
    const answer = guestRoutes.fold.result(await response.json())
    if (!answer.ok) return response.status === 404 && answer.refusal === "deck" ? { ok: false } : undefined
    const view = doom.readFold(answer.fold)
    if (view === undefined) return undefined
    return { ok: true, name: answer.name, owner: answer.owner, role: answer.role, view }
  } catch {
    return undefined
  }
}

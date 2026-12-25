import type * as doom from "@airdesign/doom"
import { intentWrites } from "./editor-intents"
import { storedWrites } from "./stored-pictures"
import type { EditorClient } from "./use-deck"

type Client = { readonly deck: string } & Pick<EditorClient, "view" | "mint" | "push">
type Look = Omit<Extract<doom.Intent, { op: "variables" }>, "op">

export function pushLook(client: Client, look: Look): void {
  const view = client.view()
  const made = intentWrites(view, [{ op: "variables", ...look }], { mint: client.mint })
  if (made !== null) client.push(storedWrites(client.deck, view, made.writes))
}

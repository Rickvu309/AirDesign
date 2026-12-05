import { readDeckId } from "@airdesign/catalog"
import type { Doom } from "@airdesign/doom"
import type { DoomView, Opened } from "./doom-deck-types.js"
import { foldCaught, followDoom } from "./doom-follow.js"
import type { DoomRemote } from "./doom-remote.js"

type OpenedView = Exclude<Opened, { readonly ok: true }> | { readonly ok: true; readonly deck: DoomView }

export async function openDoomView(
  remote: Pick<DoomRemote, "open" | "since" | "screenshots">,
  id: string,
): Promise<OpenedView> {
  const read = readDeckId(id)
  if (!read.ok) return { ok: false, refusal: "deck" }
  const { deck } = read
  const answer = await remote.open({ deck, onces: [] })
  if (!answer.ok) return answer.refusal === "edit" ? { ok: false, refusal: "payload" } : answer

  let fold = answer.fold
  const listeners = new Set<() => void>()
  const view = () => fold
  const tell = () => {
    for (const listener of listeners) listener()
  }
  const adopt = (next: Doom) => {
    if (next === fold) return
    fold = next
    tell()
  }
  const { shown } = followDoom({
    deck,
    remote,
    revision: () => fold.rev,
    leave: async () => "gone",
    async resync() {
      const asked = fold
      const answer = await remote.open({ deck, onces: [] })
      if (answer.ok && (fold === asked || answer.fold.rev >= fold.rev)) adopt(answer.fold)
      return answer.ok
    },
    apply(edits) {
      const next = foldCaught(fold, edits)
      if (next === undefined) return false
      adopt(next)
      return true
    },
    tell,
  })
  return {
    ok: true,
    deck: {
      deck,
      view,
      server: view,
      ...shown,
      subscribe(listener) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    },
  }
}

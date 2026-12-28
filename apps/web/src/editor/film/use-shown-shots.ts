import type * as doom from "@airdesign/doom"
import { useEffect } from "react"
import type { AiraNow } from "@/aira/aira-remote"
import { filmOf, readFilm } from "@/film-read/read-film"
import { type EditorClient, useAgentShots } from "../deck-session/index"
import { calm } from "./moving-shot"
import type { useFilmPlayer } from "@/film-watch/use-film-player"

type Shown = {
  readonly player: ReturnType<typeof useFilmPlayer>
  readonly layers: Parameters<typeof readFilm>[1]
  readonly seen: (view: doom.Doom) => doom.Doom
  readonly busy: boolean
  readonly messages: AiraNow["said"] | undefined
}

export function useShownShots(client: EditorClient, { player, layers, seen, busy, messages }: Shown) {
  const showShot = (slide: doom.NodeId) => {
    const now = readFilm(seen(client.view()), layers)
    const changed = filmOf(now)
    const index = now.cuts.findIndex((each) => each.slide === slide)
    if (changed === null || index === -1) return
    if (calm()) player.land(changed, index)
    else player.show(changed, index)
  }
  const { follow, forget } = player
  useAgentShots(client, busy, (shots) => {
    const [first] = shots
    if (!calm()) player.arrive(shots)
    else if (first !== undefined && !player.stays()) showShot(first)
  })
  useEffect(follow, [messages, follow])
  useEffect(() => {
    if (busy) forget()
  }, [busy, forget])
  return showShot
}

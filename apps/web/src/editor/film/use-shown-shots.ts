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
  readonly talk: AiraNow | null
}

export function useShownShots(client: EditorClient, { player, layers, seen, busy, talk }: Shown) {
  const go = (slide: doom.NodeId, written: boolean) => {
    const now = readFilm(seen(client.view()), layers)
    const changed = filmOf(now)
    const index = now.cuts.findIndex((each) => each.slide === slide)
    if (changed === null || index === -1) return
    if (calm()) player.land(changed, index, written)
    else player.show(changed, index)
  }
  const [messages, end] = [talk?.said, talk?.end]
  const { airaTurn, follow, forget } = player
  useAgentShots(client, busy, (shots) => {
    const [first] = shots
    if (!calm()) player.arrive(shots)
    else if (first !== undefined && !player.stays()) go(first, true)
  })
  useEffect(follow, [messages, follow])
  useEffect(() => {
    airaTurn(end === "working" || end === "done" ? end : "cut")
  }, [end, airaTurn])
  useEffect(() => {
    if (busy) forget()
  }, [busy, forget])
  return (slide: doom.NodeId) => {
    go(slide, false)
  }
}

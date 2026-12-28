import * as doom from "@airdesign/doom"
import { startRules } from "@airdesign/taste"
import { useEffect } from "react"
import type { AiraNow } from "@/aira/aira-remote"
import { filmCopy } from "@/copy/film-copy"
import type { EditorClient } from "../deck-session/index"

const ideas: readonly string[] = filmCopy.start.opening.ideas

const longest = 48

export function filmNameFrom(now: Pick<AiraNow, "count" | "asked" | "title" | "settled"> | null): string | undefined {
  if (now === null || now.settled || now.count !== 1) return undefined
  const { asked = "", title = "" } = now
  if (title === "" || ideas.includes(asked.trim())) return undefined
  if (title.length <= longest) return title
  const end = title.lastIndexOf(" ", longest)
  return end > 0 ? title.slice(0, end) : [...title].slice(0, longest).join("")
}

export function useFilmName(client: EditorClient, now: AiraNow | null) {
  const name = filmNameFrom(now)
  useEffect(() => {
    if (name === undefined || client.role() === "can-view") return
    const view = client.view()
    const deck = doom.deckNode(view)
    if (deck === undefined || doom.deckName(view) !== startRules.deckName.motion) return
    client.push([
      { node: deck.id, prop: "name", value: name },
      { node: deck.id, prop: "nameFollows", value: true },
    ])
  }, [client, name])
}

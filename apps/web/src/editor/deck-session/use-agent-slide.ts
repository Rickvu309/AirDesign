import type * as doom from "@airdesign/doom"
import { useEffect, useRef } from "react"
import { agentShots, agentSlide } from "@/editing/agent-arrivals"
import type { EditorClient } from "./use-deck"

type Watched = Pick<EditorClient, "view" | "subscribe" | "caught">
type Wrote<Seen> = (before: doom.Doom, after: doom.Doom, caught: doom.Rev) => Seen | undefined

function useAgentWrites<Seen>(client: Watched, held: boolean, wrote: Wrote<Seen>, show: (seen: Seen) => void) {
  const pressed = useRef(new Set<number>())
  useEffect(() => {
    const down = pressed.current
    const press = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-canvas-stage], [data-film-timeline]") !== null)
        down.add(event.pointerId)
    }
    const lift = (event: PointerEvent) => down.delete(event.pointerId)
    const clear = () => down.clear()
    window.addEventListener("pointerdown", press, true)
    window.addEventListener("pointerup", lift, true)
    window.addEventListener("pointercancel", lift, true)
    window.addEventListener("blur", clear)
    return () => {
      window.removeEventListener("pointerdown", press, true)
      window.removeEventListener("pointerup", lift, true)
      window.removeEventListener("pointercancel", lift, true)
      window.removeEventListener("blur", clear)
    }
  }, [])
  const latest = useRef({ held, show })
  useEffect(() => {
    latest.current = { held, show }
  })
  useEffect(() => {
    let seen = client.view()
    return client.subscribe(() => {
      const view = client.view()
      if (view === seen) return
      const before = seen
      seen = view
      const made = latest.current.held || pressed.current.size > 0 ? undefined : wrote(before, view, client.caught())
      if (made !== undefined) latest.current.show(made)
    })
  }, [client, wrote])
}

export const useAgentSlide = (client: Watched, held: boolean, show: (slide: doom.NodeId) => void) =>
  useAgentWrites(client, held, agentSlide, show)

export const useAgentShots = (client: Watched, held: boolean, show: (shots: readonly doom.NodeId[]) => void) =>
  useAgentWrites(client, held, agentShots, show)

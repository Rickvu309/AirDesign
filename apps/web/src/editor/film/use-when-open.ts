import { useEffect, useState } from "react"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import { useLatestCallback } from "../slide-list/index"

type Waits<Asked> = { readonly asked: Asked; readonly past: FilmPlayer["player"] }

export function useWhenOpen<Asked>(film: FilmPlayer, go: (asked: Asked) => void) {
  const { player, trouble, retry } = film
  const [waits, setWaits] = useState<Waits<Asked> | null>(null)
  const goNow = useLatestCallback(go)
  useEffect(() => {
    if (waits === null) return
    const isLost = trouble === "closed" || trouble === "browser"
    if (!isLost && (player === null || player === waits.past)) return
    setWaits(null)
    if (!isLost) goNow(waits.asked)
  }, [waits, player, trouble, goNow])
  return {
    isOpening: waits !== null,
    ask: (asked: Asked) => {
      if (player !== null && trouble !== "drawing") {
        go(asked)
        return
      }
      setWaits({ asked, past: player })
      if (trouble === "drawing") retry()
    },
    drop: () => setWaits(null),
  }
}

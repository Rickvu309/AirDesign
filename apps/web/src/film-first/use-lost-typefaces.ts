import * as doom from "@airdesign/doom"
import { fellBackFonts, retryFallenFonts, slowFonts, waitForDoomFonts } from "@airdesign/render"
import { useCallback, useEffect, useState } from "react"
import type { FilmRead } from "@/film-read/read-film"
import type { LiveView } from "@/lib/doom-slice"

type Seen = (view: doom.Doom) => doom.Doom

export const typefaceWait = 3000
const soon = 5000
const none: readonly string[] = []

export function useLostTypefaces(
  client: LiveView,
  { read, opening, seen }: { readonly read: FilmRead; readonly opening: boolean; readonly seen: Seen },
) {
  const [lost, setLost] = useState(none)
  const [tries, setTries] = useState(0)
  const [trying, setTrying] = useState(false)
  useEffect(() => {
    if (opening) return
    let left = false
    const view = seen(client.view())
    const slides = doom.slidesOf(view).map(({ id }) => id)
    const look = async () => {
      await waitForDoomFonts(document, view, slides, true, typefaceWait).catch(() => false)
      for (let slow = slowFonts(document); !left; slow = slowFonts(document)) {
        const now = fellBackFonts(document, view, slides)
        setLost((was) => (was.join() === now.join() ? was : now))
        setTrying(slow !== null)
        if (slow === null) return
        await slow
      }
    }
    void look()
    return () => {
      left = true
    }
  }, [client, read, opening, seen, tries])
  const again = useCallback(() => {
    retryFallenFonts(document)
    setTrying(true)
    setTries((was) => was + 1)
  }, [])
  const waits = lost.length > 0 && !trying
  const isFirst = tries === 0
  useEffect(() => {
    if (!waits) return
    const timer = isFirst ? setTimeout(again, soon) : undefined
    window.addEventListener("online", again)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("online", again)
    }
  }, [waits, isFirst, again])
  return { lost, trying, again }
}

export type Typefaces = ReturnType<typeof useLostTypefaces>

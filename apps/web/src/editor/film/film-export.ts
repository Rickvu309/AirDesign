import type { OpenFilm } from "@airdesign/film"
import { useCallback, useEffect, useRef, useState } from "react"
import { saveFile } from "@/lib/save-file"

export const videoSizes = [720, 1080, 2160] as const
export type VideoSize = (typeof videoSizes)[number]
export type Making =
  | { readonly kind: "idle" }
  | { readonly kind: "making"; readonly share: number; readonly left: number | null }
  | { readonly kind: "made"; readonly save: () => void }
  | { readonly kind: "failed" }

type Exporter = Pick<OpenFilm, "export">

const told = 0.03
const idle: Making = { kind: "idle" }

export function secondsLeft(first: number, share: number, elapsed: number): number | null {
  const done = share - first
  return done < told ? null : (elapsed / done) * (1 - share)
}

export function useFilmExport(player: Exporter | null, time: Pick<Performance, "now"> = performance) {
  const [making, setMaking] = useState<Making>(idle)
  const running = useRef<AbortController | null>(null)
  const stop = useCallback(() => {
    running.current?.abort()
    running.current = null
    setMaking(idle)
  }, [])
  useEffect(
    () => () => {
      running.current?.abort()
      running.current = null
    },
    [],
  )
  const make = async (size: VideoSize, name: string) => {
    if (player === null || running.current !== null) return
    const mine = new AbortController()
    running.current = mine
    const began = time.now()
    let first: number | null = null
    const tell = (share: number) => {
      if (running.current !== mine) return
      first ??= share
      setMaking({ kind: "making", share, left: secondsLeft(first, share, (time.now() - began) / 1000) })
    }
    setMaking({ kind: "making", share: 0, left: null })
    try {
      const blob = await player.export({ short: size, signal: mine.signal, onProgress: tell })
      if (running.current !== mine) return
      const save = () => saveFile({ blob, name })
      save()
      setMaking({ kind: "made", save })
    } catch {
      if (running.current === mine) setMaking({ kind: "failed" })
    } finally {
      if (running.current === mine) running.current = null
    }
  }
  return { making, make, stop }
}

import type { OpenFilm } from "@airdesign/film"
import { useCallback, useEffect, useRef, useState } from "react"
import { saveFile } from "@/lib/save-file"

export const videoSizes = [720, 1080, 2160] as const
type VideoSize = (typeof videoSizes)[number]
export const videoQualities = ["quick", "best"] as const
type VideoQuality = (typeof videoQualities)[number]
export type VideoWish = { readonly size: VideoSize; readonly quality: VideoQuality }
type Flash = { readonly from: number; readonly to: number }
export type ExportTime = number | "soon" | "unknown" | null
export type Making =
  | { readonly kind: "idle" }
  | { readonly kind: "making"; readonly share: number; readonly left: number | null }
  | { readonly kind: "made"; readonly save: () => void; readonly flashes: readonly Flash[] }
  | { readonly kind: "failed" }

type Exporter = Pick<OpenFilm, "export">
type Estimator = Pick<OpenFilm, "estimate">

const told = 0.03
const idle: Making = { kind: "idle" }
const samples = { quick: { passes: 8 }, best: {} } as const
const drawnAs = ({ size, quality }: VideoWish) => ({ short: size, ...samples[quality] })

export function secondsLeft(first: number, share: number, elapsed: number): number | null {
  const done = share - first
  return done < told ? null : (elapsed / done) * (1 - share)
}

export function useExportTime(player: Estimator | null, { size, quality }: VideoWish, drawn: number): ExportTime {
  const [told, setTold] = useState<{ readonly of: string; readonly time: ExportTime } | null>(null)
  const of = `${String(size)} ${quality}`
  const time = told?.of === of ? told.time : null
  const news = time === "soon" ? drawn : Math.floor(drawn * 20)
  useEffect(() => {
    let left = false
    const tell = (time: ExportTime) => {
      if (!left) setTold({ of, time })
    }
    player?.estimate(drawnAs({ size, quality })).then(
      (seconds) => tell(seconds ?? "soon"),
      () => tell("unknown"),
    )
    return () => {
      left = true
    }
  }, [player, of, size, quality, news])
  return time === "soon" && drawn === 1 ? "unknown" : time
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
  const make = async (wish: VideoWish, name: string) => {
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
      let flashes: readonly Flash[] = []
      const blob = await player.export({
        ...drawnAs(wish),
        signal: mine.signal,
        onProgress: tell,
        onFlashes: (found) => {
          flashes = found
        },
      })
      if (running.current !== mine) return
      const save = () => saveFile({ blob, name })
      save()
      setMaking({ kind: "made", save, flashes })
    } catch {
      if (running.current === mine) setMaking({ kind: "failed" })
    } finally {
      if (running.current === mine) running.current = null
    }
  }
  return { making, make, stop }
}

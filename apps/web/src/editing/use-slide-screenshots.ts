import { useEffect, useRef } from "react"
import type { DoomDeck } from "@airdesign/live"
import { nextTask, whenIdle } from "./paint-frames"
import { captureSlide } from "./slide-capture"
import { reportSlideScreenshots, unresolvedAssets } from "./slide-screenshot-report"

export const quietFor = 1_000
export const retryAfter = 5_000
const idleWithin = 2_000

export function SlideScreenshots(props: {
  readonly client: Parameters<typeof useSlideScreenshots>[0]
  readonly assetUrl: (asset: string) => string | undefined
}): null {
  useSlideScreenshots(props.client, props.assetUrl)
  return null
}

export function useSlideScreenshots(
  client: Pick<DoomDeck, "server" | "reportScreenshots" | "subscribe" | "screenshotsWanted"> &
    Partial<Pick<DoomDeck, "pending">>,
  assetUrl: (asset: string) => string | undefined,
): void {
  const urls = useRef(assetUrl)
  const wake = useRef<() => void>(() => undefined)
  useEffect(() => {
    urls.current = assetUrl
    wake.current()
  }, [assetUrl])

  useEffect(() => {
    let live = true
    let running = false
    let lastRun = Number.NEGATIVE_INFINITY
    let timer: ReturnType<typeof setTimeout> | undefined
    const run = async () => {
      if (!live || running || (client.pending?.().length ?? 0) > 0 || !client.screenshotsWanted()) return
      running = true
      lastRun = Date.now()
      const fold = client.server()
      let reached = false
      try {
        reached = await reportSlideScreenshots({
          view: fold,
          send: async (screenshots) => {
            const answer = await client.reportScreenshots(fold.rev, screenshots)
            return answer.ok ? answer.missing : null
          },
          capture: async (slide) => {
            await whenIdle(idleWithin)
            return captureSlide(fold, slide, urls.current)
          },
          ready: (slide) => unresolvedAssets(fold, slide, urls.current).length === 0,
          current: () => live && client.server() === fold,
        })
      } catch {
        reached = false
      } finally {
        running = false
      }
      if (!live) return
      clearTimeout(timer)
      if (!client.screenshotsWanted()) return
      if (client.server() !== fold) timer = setTimeout(() => void run(), quietFor)
      else if (!reached) timer = setTimeout(() => void run(), retryAfter)
    }
    let asked = false
    const later = () => {
      if (!client.screenshotsWanted()) {
        asked = false
        clearTimeout(timer)
        return
      }
      clearTimeout(timer)
      const wait = asked ? Math.max(0, lastRun + quietFor - Date.now()) : 0
      if (wait === 0 && document.visibilityState === "hidden") void nextTask().then(run)
      else timer = setTimeout(() => void run(), wait)
      asked = true
    }
    wake.current = later
    later()
    const stop = client.subscribe(later)
    return () => {
      live = false
      wake.current = () => undefined
      clearTimeout(timer)
      stop()
    }
  }, [client])
}

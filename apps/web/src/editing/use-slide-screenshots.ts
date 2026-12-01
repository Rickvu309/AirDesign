import { useEffect, useRef } from "react"
import type { DoomDeck } from "@airdesign/live"
import { captureSlide } from "./slide-capture"
import { reportSlideScreenshots, unresolvedAssets } from "./slide-screenshot-report"

export const quietFor = 1_000
export const retryAfter = 5_000
const idleWithin = 2_000

function idle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => resolve(), { timeout: idleWithin })
    else setTimeout(resolve, 0)
  })
}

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
    let timer: ReturnType<typeof setTimeout> | undefined
    const run = async () => {
      if (running || (client.pending?.().length ?? 0) > 0 || !client.screenshotsWanted()) return
      running = true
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
            await idle()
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
      timer = setTimeout(() => void run(), asked ? quietFor : 0)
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

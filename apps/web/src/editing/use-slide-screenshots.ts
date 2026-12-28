import { useEffect, useRef } from "react"
import type * as doom from "@airdesign/doom"
import type { DoomDeck } from "@airdesign/live"
import { nextTask, whenIdle } from "./paint-frames"
import { captureSlide } from "./slide-capture"
import { picturesOn, reportSlideScreenshots, type SlideCapture, unresolvedAssets } from "./slide-screenshot-report"

export const quietFor = 1_000
const retryAfter = 5_000
const idleWithin = 2_000

type AssetUrl = (asset: string) => string | undefined
type Capture = (view: doom.Doom, slide: doom.NodeId) => Promise<SlideCapture>

type Pictures = {
  readonly landed: (asset: string) => boolean
  readonly load: (assets: readonly string[]) => Promise<boolean> | undefined
}

const anyAsset: AssetUrl = (asset) => asset

export function SlideScreenshots(props: {
  readonly client: Parameters<typeof useSlideScreenshots>[0]
  readonly assetUrl?: AssetUrl
  readonly capture?: Capture
  readonly pictures?: Pictures
}): null {
  useSlideScreenshots(props.client, props.assetUrl, props.capture, props.pictures)
  return null
}

export function useSlideScreenshots(
  client: Pick<DoomDeck, "server" | "reportScreenshots" | "subscribe" | "screenshotsWanted"> &
    Partial<Pick<DoomDeck, "pending">>,
  assetUrl: AssetUrl = anyAsset,
  capture?: Capture,
  pictures?: Pictures,
): void {
  const urls = useRef(assetUrl)
  const own = useRef(capture)
  const held = useRef(pictures)
  const wake = useRef<() => void>(() => undefined)
  useEffect(() => {
    held.current = pictures
  }, [pictures])
  useEffect(() => {
    urls.current = assetUrl
    own.current = capture
    wake.current()
  }, [assetUrl, capture])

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
            if ((await held.current?.load(picturesOn(fold, slide))) === false) return null
            await whenIdle(idleWithin)
            return own.current?.(fold, slide) ?? captureSlide(fold, slide, urls.current)
          },
          ready: (slide) =>
            held.current === undefined
              ? unresolvedAssets(fold, slide, urls.current).length === 0
              : picturesOn(fold, slide).every(held.current.landed),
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

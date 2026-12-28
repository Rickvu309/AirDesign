import { screenshotType, type ShotMoment, type SlideScreenshots } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

const assetPattern = /^[0-9a-f]{64}$/

export async function slideKey(view: doom.Doom, slide: doom.NodeId): Promise<string> {
  const bytes = new TextEncoder().encode(doom.slideKeyText(view, slide))
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

export function unresolvedAssets(
  view: doom.Doom,
  slide: doom.NodeId,
  assetUrl: (asset: string) => string | undefined,
): readonly string[] {
  const found = new Set<string>()
  const waiting = [slide]
  for (let id = waiting.pop(); id !== undefined; id = waiting.pop()) {
    const fills = (view.nodes.get(id) as { readonly fills?: readonly doom.Paint[] } | undefined)?.fills ?? []
    for (const paint of fills)
      if (paint.kind === "image" && assetPattern.test(paint.asset) && assetUrl(paint.asset) === undefined)
        found.add(paint.asset)
    waiting.push(...[...(view.children.get(id) ?? [])].reverse())
  }
  return [...found]
}

export const picturesOn = (view: doom.Doom, slide: doom.NodeId): readonly string[] =>
  unresolvedAssets(view, slide, () => undefined)

export type SlideCapture =
  | string
  | { readonly data: string; readonly moments: readonly ShotMoment[] }
  | { readonly failure: "fonts" }
  | null

export async function reportSlideScreenshots(args: {
  readonly view: doom.Doom
  readonly send: (screenshots: SlideScreenshots) => Promise<readonly doom.NodeId[] | null>
  readonly capture: (slide: doom.NodeId) => Promise<SlideCapture>
  readonly ready: (slide: doom.NodeId) => boolean
  readonly current: () => boolean
}): Promise<boolean> {
  const { view, send, capture, ready, current } = args
  const slides = doom.slidesOf(view).map((slide) => slide.id)
  const keys = await Promise.all(slides.map(async (slide) => ({ slide, key: await slideKey(view, slide) })))
  const asked = new Set<doom.NodeId>()
  let fontFailed = false
  let missing = await send({ keys, images: [] })
  while (missing !== null && current()) {
    const slide = missing.find((each) => !asked.has(each) && ready(each))
    if (slide === undefined) return !fontFailed
    asked.add(slide)
    const data = await capture(slide)
    if (data === null || !current()) continue
    const key = keys.find((each) => each.slide === slide)?.key
    if (key === undefined) continue
    if (typeof data === "string" || "data" in data) {
      const image: SlideScreenshots["images"][number] = {
        slide,
        key,
        type: screenshotType,
        data: typeof data === "string" ? data : data.data,
      }
      missing = typeof data === "string" ? null : await send({ keys, images: [{ ...image, moments: data.moments }] })
      missing ??= await send({ keys, images: [image] })
    } else {
      fontFailed = true
      missing = await send({ keys, images: [], fontFailures: [{ slide, key }] })
    }
  }
  return missing !== null
}

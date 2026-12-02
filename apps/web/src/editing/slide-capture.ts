import * as doom from "@airdesign/doom"
import { DoomSlide, waitForDoomFonts } from "@airdesign/render"
import { createElement } from "react"
import { paintedElement, PictureFontError } from "./painted-picture"
import { encodeScreenshot, jpegOf, screenshotFit } from "./slide-screenshots"
import { unresolvedAssets } from "./slide-screenshot-report"
import type { SlideCapture } from "./slide-screenshot-report"

function paintSlide(
  view: doom.Doom,
  slide: doom.NodeId,
  assetUrl: (asset: string) => string | undefined,
  width: number,
  height: number,
) {
  return paintedElement(
    createElement(DoomSlide, { doom: view, slide, width, assetUrl }),
    width,
    height,
    true,
    (host) => host.querySelector("[data-fonts-pending]") === null,
  )
}

export async function captureSlide(
  view: doom.Doom,
  slide: doom.NodeId,
  assetUrl: (asset: string) => string | undefined,
): Promise<SlideCapture> {
  if (!(await waitForDoomFonts(document, view, [slide]))) return { failure: "fonts" }
  const { size } = doom.deckOf(view)
  const width = Math.min(screenshotFit.width, size.w)
  const height = Math.ceil((width * size.h) / size.w)
  try {
    const { image } = await paintSlide(view, slide, assetUrl, width, height)
    return jpegOf(image, width, height)
  } catch (error) {
    if (error instanceof PictureFontError) return { failure: "fonts" }
    throw error
  }
}

export async function captureReviewSlides(
  view: doom.Doom,
  assetUrl: (asset: string) => string | undefined,
  {
    groups,
    bytesPerImage,
    signal,
  }: {
    readonly groups: readonly (readonly string[])[]
    readonly bytesPerImage: number
    readonly signal: AbortSignal
  },
): Promise<readonly string[] | undefined> {
  const { size } = doom.deckOf(view)
  const images: string[] = []
  for (const group of groups) {
    const slides = group.map(doom.readNodeId)
    if (!slides.every((slide) => slide !== undefined)) return undefined
    if (
      slides.some(
        (slide) => view.nodes.get(slide)?.type !== "slide" || unresolvedAssets(view, slide, assetUrl).length > 0,
      )
    )
      return undefined
    if (!(await waitForDoomFonts(document, view, slides))) return undefined
    const columns = Math.min(2, group.length)
    const rows = Math.ceil(group.length / columns)
    const gutter = columns > 1 ? 8 : 0
    const scale = Math.min(
      1,
      (screenshotFit.width - gutter) / (size.w * columns),
      (screenshotFit.height - gutter) / (size.h * rows),
    )
    const width = Math.max(1, Math.floor(size.w * scale))
    const height = Math.max(1, Math.floor(size.h * scale))
    const sheet = new OffscreenCanvas(columns * width + (columns - 1) * gutter, rows * height + (rows - 1) * gutter)
    const context = sheet.getContext("2d")
    if (context === null) return undefined
    context.fillStyle = "gainsboro"
    context.fillRect(0, 0, sheet.width, sheet.height)
    for (const [index, slide] of slides.entries()) {
      signal.throwIfAborted()
      const { image } = await paintSlide(view, slide, assetUrl, width, height)
      const x = (index % columns) * (width + gutter)
      const y = Math.floor(index / columns) * (height + gutter)
      context.fillStyle = "white"
      context.fillRect(x, y, width, height)
      context.drawImage(image, x, y, width, height)
    }
    signal.throwIfAborted()
    const encoded = await encodeScreenshot(sheet, bytesPerImage, [0.85, 0.6, 0.4, 0.25, 0.1])
    if (encoded === null) return undefined
    images.push(encoded)
  }
  return images
}

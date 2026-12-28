import { screenshotWidths } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { DoomSlide, waitForDoomFonts } from "@airdesign/render"
import { createElement } from "react"
import { PictureFontError, pictureSession } from "./painted-picture"
import { encodeScreenshot, whiteCanvas } from "./slide-screenshots"
import type { SlideCapture } from "./slide-screenshot-report"

type SlideCaptureSession = {
  readonly capture: (
    view: doom.Doom,
    slide: doom.NodeId,
    assetUrl: (asset: string) => string | undefined,
  ) => Promise<OffscreenCanvas | "fonts" | null>
  readonly close: () => void
}

export function slideCaptureSession(width: number, height: number): SlideCaptureSession {
  const session = pictureSession(width, height)
  return {
    async capture(view, slide, assetUrl) {
      try {
        const { image, fonts } = await session.paint(
          createElement(DoomSlide, { doom: view, slide, width, assetUrl }),
          true,
          (host) => host.querySelector("[data-fonts-pending]") === null,
        )
        return await whiteCanvas(image, width, height, fonts)
      } catch (error) {
        if (error instanceof PictureFontError) return "fonts"
        throw error
      }
    },
    close: () => session.close(),
  }
}

export async function slideCanvas(
  view: doom.Doom,
  slide: doom.NodeId,
  assetUrl: (asset: string) => string | undefined,
  width: number,
  fallBack = false,
): Promise<OffscreenCanvas | "fonts" | null> {
  if (!(await waitForDoomFonts(document, view, [slide], fallBack))) return "fonts"
  const { size } = doom.deckOf(view)
  const height = Math.ceil((width * size.h) / size.w)
  const session = slideCaptureSession(width, height)
  try {
    return await session.capture(view, slide, assetUrl)
  } finally {
    session.close()
  }
}

export async function captureSlide(
  view: doom.Doom,
  slide: doom.NodeId,
  assetUrl: (asset: string) => string | undefined,
): Promise<SlideCapture> {
  if (doom.deckProduct(view) === "motion") return null
  const canvas = await slideCanvas(view, slide, assetUrl, Math.min(screenshotWidths.usual, doom.deckOf(view).size.w))
  if (canvas === "fonts") return { failure: "fonts" }
  return canvas === null ? null : encodeScreenshot(canvas)
}

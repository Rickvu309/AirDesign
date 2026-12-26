import { screenshotWidths } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { DoomSlide, waitForDoomFonts } from "@airdesign/render"
import { createElement } from "react"
import { paintedElement, PictureFontError } from "./painted-picture"
import { encodeScreenshot, whiteCanvas } from "./slide-screenshots"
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
  try {
    const { image } = await paintSlide(view, slide, assetUrl, width, height)
    return await whiteCanvas(image, width, height)
  } catch (error) {
    if (error instanceof PictureFontError) return "fonts"
    throw error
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

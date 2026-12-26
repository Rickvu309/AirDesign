import type * as doom from "@airdesign/doom"
import type { OpenFilm } from "@airdesign/film"
import type { SlideCapture } from "@/editing/slide-screenshot-report"
import { encodeScreenshot } from "@/editing/slide-screenshots"
import { framesIn } from "./film-time"
import { filmOf, readFilm } from "./read-film"
import { ratios } from "./shot-pictures"
import { askStill } from "./still-line"

const across = 2
const moments = across * across
const cellArea = 640 * 360
const gap = 8
const passes = 6

export async function shotSheet(
  player: Pick<OpenFilm, "draw">,
  view: doom.Doom,
  slide: doom.NodeId,
): Promise<SlideCapture> {
  const film = filmOf(readFilm(view))
  const shot = film?.shots.find(({ id }) => id === slide)
  if (film == null || shot === undefined) return null
  const height = Math.round(Math.sqrt(cellArea / ratios[film.shape]))
  const width = Math.round(height * ratios[film.shape])
  const canvas = new OffscreenCanvas(width * across + gap, height * across + gap)
  const pen = canvas.getContext("2d")
  if (pen === null) return null
  pen.fillStyle = "white"
  pen.fillRect(0, 0, canvas.width, canvas.height)
  const last = Math.max(0, Math.ceil(framesIn(film, shot.beats)) - 1)
  for (let at = 0; at < moments; at += 1) {
    const moment = Math.round((last * at) / (moments - 1))
    const { image: drawn } = askStill(player, [shot, moment, { width, height }, passes], true)
    const image = await drawn
    if (image === null) return null
    pen.drawImage(image, (at % across) * (width + gap), Math.floor(at / across) * (height + gap))
    image.close()
  }
  return encodeScreenshot(canvas)
}

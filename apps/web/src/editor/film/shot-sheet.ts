import type { ShotMoment, StandingBox } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"
import type { OpenFilm, Shot } from "@airdesign/film"
import type { SlideCapture } from "@/editing/slide-screenshot-report"
import { encodeScreenshot } from "@/editing/slide-screenshots"
import { framesIn } from "./film-time"
import { filmOf, readFilm } from "./read-film"
import { ratios } from "./shot-pictures"
import { askStill } from "./still-line"

const across = 2
const moments = across * across
const cellArea = 480 * 270
const gap = 8
const passes = 4
const mostSeen = 24
const seenEach = 0.5
const lettersSeen = 100
const longestLetter = 8

type Placed = { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

const rounded = (value: number) => Math.round(Math.max(-1_000, Math.min(1_000, value)) * 1_000) / 1_000
const boxOf = ({ x, y, width, height }: Placed): StandingBox => [
  rounded(x),
  rounded(y),
  rounded(width),
  rounded(height),
]

function momentsOf(player: Pick<OpenFilm, "stands">, shot: Shot, last: number): Promise<readonly ShotMoment[]> {
  const steps = Math.min(mostSeen, Math.ceil(shot.beats / seenEach) + 1) - 1
  return Promise.all(
    Array.from({ length: steps + 1 }, async (_, at): Promise<ShotMoment> => {
      const { boxes, letters } = await player.stands(shot, Math.round((last * at) / steps))
      return {
        beat: rounded((shot.beats * at) / steps),
        things: boxes.map((box) => (box === null ? null : boxOf(box))),
        letters: letters.slice(0, lettersSeen).map((letter) => [letter.text.slice(0, longestLetter), ...boxOf(letter)]),
      }
    }),
  )
}

export async function shotSheet(
  player: Pick<OpenFilm, "draw" | "stands">,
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
  const seen = momentsOf(player, shot, last)
  for (let at = 0; at < moments; at += 1) {
    const moment = Math.round((last * at) / (moments - 1))
    const { image: drawn } = askStill(player, [shot, moment, { width, height }, passes], true)
    const image = await drawn
    if (image === null) return null
    pen.drawImage(image, (at % across) * (width + gap), Math.floor(at / across) * (height + gap))
    image.close()
  }
  const data = await encodeScreenshot(canvas)
  return data === null ? null : { data, moments: await seen }
}

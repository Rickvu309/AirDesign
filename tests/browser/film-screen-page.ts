import { type Film, openFilm } from "../../packages/film/src/index.ts"

const chart = async (after: boolean, high = 360) => {
  const picture = new OffscreenCanvas(640, high)
  const pen = picture.getContext("2d")!
  const fill = (colour: string, x: number, y: number, width: number, height: number) => {
    pen.fillStyle = colour
    pen.fillRect(x, y, width, height)
  }
  if (after) fill("rgb(250, 250, 250)", 0, 0, 640, high)
  fill("rgb(30, 90, 220)", 500, 310, 100, 30)
  fill("rgb(255, 255, 255)", 530, 320, 40, 8)
  if (after) for (const [at, long] of [380, 300, 160].entries()) fill("rgb(200, 50, 40)", 60, 60 + at * 60, long, 32)
  return picture.convertToBlob({ type: "image/png" })
}

async function screened(film: Film, beats: readonly number[], { width, height } = { width: 320, height: 180 }) {
  const failed: string[] = []
  const opened = await openFilm({
    film,
    canvas: document.querySelector("canvas")!,
    short: 72,
    passes: 2,
    media: async (id) => (id === "after" ? chart(true) : chart(false, 420)),
    on(news) {
      if ("reason" in news) failed.push(news.reason)
    },
  })
  const pixelsOf = (image: ImageBitmap) => {
    const pen = new OffscreenCanvas(width, height).getContext("2d")!
    const large = Math.min(width / image.width, height / image.height)
    const [across, down] = [image.width * large, image.height * large]
    pen.fillStyle = "rgb(250, 250, 250)"
    pen.fillRect(0, 0, width, height)
    pen.drawImage(image, (width - across) / 2, (height - down) / 2, across, down)
    return pen.getImageData(0, 0, width, height).data
  }
  const real = pixelsOf(await createImageBitmap(await chart(true)))
  const seen = []
  for (const beat of beats) {
    const drawn = pixelsOf((await opened.draw(film.shots[0], Math.round(beat * 12), { width, height }, 1))!)
    let [far, red] = [0, 0]
    for (let at = 0; at < drawn.length; at += 4) {
      const apart = Math.max(...[0, 1, 2].map((channel) => Math.abs(drawn[at + channel]! - real[at + channel]!)))
      if (apart > 24) far++
      if (drawn[at]! > 110 && drawn[at + 1]! < 100 && drawn[at + 2]! < 100) red++
    }
    seen.push({ apart: far / width / height, red: red / width / height })
  }
  await opened.close()
  return { seen, failed }
}

export const filmTries = { screened }

Object.assign(window, { filmTries })

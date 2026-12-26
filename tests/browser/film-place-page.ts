import { type Film, openFilm } from "../../packages/film/src/index.ts"

const street = { near: 0.5, far: 100, high: 1.5, lens: 0.8 }
const size = { width: 256, height: 144 }

const drawn = async (paint: (pen: OffscreenCanvasRenderingContext2D) => void) => {
  const picture = new OffscreenCanvas(size.width, size.height)
  paint(picture.getContext("2d")!)
  return picture.convertToBlob()
}

const toy = async () =>
  drawn((pen) => {
    pen.fillStyle = "rgb(200, 50, 40)"
    pen.fillRect(98, 48, 60, 48)
  })

const photo = async () =>
  drawn((pen) => {
    pen.fillStyle = "rgb(120, 170, 220)"
    pen.fillRect(0, 0, size.width, 72)
    pen.fillStyle = "rgb(150, 145, 130)"
    pen.fillRect(0, 72, size.width, 72)
  })

const depth = async () =>
  drawn((pen) => {
    const { near, far, high, lens } = street
    const pixels = pen.createImageData(size.width, size.height)
    for (let at = 0; at < size.width * size.height; at++) {
      const down = (Math.floor(at / size.width) + 0.5 - size.height / 2) / size.width / lens
      const away = Math.min(far, high / Math.max(1e-3, down))
      const nearness = Math.round((1 - Math.log(away / near) / Math.log(far / near)) * 65_535)
      pixels.data.set([nearness >> 8, nearness & 255, 255, 255], at * 4)
    }
    pen.putImageData(pixels, 0, 0)
  })

async function placed(film: Film, frames: readonly number[]) {
  const failed: string[] = []
  const media = { toy, street: photo, depth }
  const opened = await openFilm({
    film,
    canvas: document.querySelector("canvas")!,
    media: async (id) => media[id as keyof typeof media](),
    on(news) {
      if ("reason" in news) failed.push(news.reason)
    },
  })
  const seen = []
  for (const frame of frames) {
    const read = new OffscreenCanvas(size.width, size.height).getContext("2d", { willReadFrequently: true })!
    read.drawImage((await opened.draw(film.shots[0], frame, size, 4))!, 0, 0)
    const { data } = read.getImageData(0, 0, size.width, size.height)
    const at = (x: number, y: number) => [...data.slice((y * size.width + x) * 4, (y * size.width + x) * 4 + 3)]
    const rows = Array.from({ length: size.height }, (_, y) => y).filter((y) => {
      const [red, green, blue] = at(128, y)
      return red! > green! * 1.8 && red! > blue! * 1.8
    })
    seen.push({
      sky: at(20, 8),
      sunny: at(236, 136),
      beyond: at(10, 138),
      shade: at(53, 122),
      top: rows[0] ?? -1,
      foot: rows.at(-1) ?? -1,
    })
  }
  await opened.close()
  return { seen, failed }
}

export const placeTries = { placed }
Object.assign(window, { filmTries: placeTries })

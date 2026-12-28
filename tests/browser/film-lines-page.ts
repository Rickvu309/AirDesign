import type { Resolved } from "../../packages/doom/src/index.ts"
import type { FlatShot } from "../../packages/film/src/flat/shot.ts"
import { openFilm } from "../../packages/film/src/index.ts"
import { layer } from "../../packages/film/src/testing/flat-film.ts"

const size = { w: 960, h: 540 }
const ink = { kind: "solid", color: "#000000", opacity: 1 } as const
const filled = (id: string, box: Parameters<typeof layer>[1]) => layer(id, box, { fills: [ink] })
const bordered = (id: string, x: number, stroke: NonNullable<Resolved["stroke"]>) =>
  layer(id, [x, 100, 100, 200], { radius: [12, 12, 12, 12], strokes: [ink], stroke })
const dashes = {
  kind: "line",
  from: { x: 0, y: 0 },
  to: { x: 200, y: 0 },
  points: [
    { x: 0, y: 0 },
    { x: 200, y: 0 },
  ],
  arrows: ["none", "none"],
} as unknown as NonNullable<Resolved["geometry"]>
const layers: readonly Resolved[] = [
  filled("upright", [100, 100, 1, 200]),
  filled("level", [150, 100, 100, 1]),
  bordered("inside", 300, { weight: 1, align: "inside", dash: "solid" }),
  bordered("outside", 500, { weight: 1, align: "outside", dash: "solid" }),
  bordered("sided", 700, { weight: 1, align: "inside", dash: "solid", sides: { t: 1, r: 0, b: 0, l: 1 } }),
  layer("dotted", [100, 400, 200, 0], {
    strokes: [ink],
    stroke: { weight: 1, align: "center", dash: "dot" },
    geometry: dashes,
  }),
]
const lines = {
  upright: { x: 100, y: 200, down: false },
  level: { x: 200, y: 100, down: true },
  insideLeft: { x: 300, y: 200, down: false },
  insideTop: { x: 350, y: 100, down: true },
  outsideLeft: { x: 499, y: 200, down: false },
  sidedLeft: { x: 700, y: 200, down: false },
  sidedTop: { x: 750, y: 100, down: true },
} as const
const beats = 8
const pans = { x: 6, y: 5 }
const whole = { x: size.w / 2, y: size.h / 2, w: size.w }
type Mover = "nothing" | "camera" | "layer" | "join"

const shotOf = (mover: Mover): FlatShot => ({
  id: "lines",
  beats,
  size,
  ground: { kind: "solid", color: "#ffffff", opacity: 1 },
  layers: [layer("all", [0, 0, size.w, size.h], { children: [...layers] })],
  camera:
    mover === "camera"
      ? [
          { at: 0, ...whole },
          { at: beats, ...whole, x: whole.x - pans.x, y: whole.y - pans.y, ease: "even" },
        ]
      : [],
  motion:
    mover === "layer"
      ? {
          all: [
            {
              keys: [
                { at: 0, x: 0, y: 0 },
                { at: beats, x: pans.x, y: pans.y, ease: "even" },
              ],
            },
          ],
        }
      : {},
  ...(mover === "join" ? { join: { how: "push", side: "bottom", beats: beats * 2, ease: "soft" } } : {}),
})

async function seen(mover: Mover, frames: readonly number[]) {
  const shot = shotOf(mover)
  const film = { shape: "16:9", bpm: 120, fps: 30, material: [] } as const
  const player = await openFilm({
    film: { ...film, shots: [{ ...shotOf("nothing"), id: "first", beats: beats * 2 }, shot] },
    canvas: document.querySelector("canvas")!,
    media: async () => new Blob(),
  })
  const pen = new OffscreenCanvas(size.w, size.h).getContext("2d", { willReadFrequently: true })!
  const darkIn = (x: number, y: number, w: number, h: number) => {
    const { data } = pen.getImageData(x, y, w, h)
    return Array.from({ length: w * h }, (_, at) => 255 - data[at * 4]!)
  }
  const pictures = []
  for (const frame of frames) {
    pen.drawImage((await player.draw(shot, frame, { width: size.w, height: size.h }, 64))!, 0, 0)
    const across = Object.entries(lines).map(([name, { x, y, down }]) => {
      const dark = down ? darkIn(x, y - 3, 1, 14) : darkIn(x - 3, y, 14, 1)
      return [name, { strongest: Math.max(...dark), ink: dark.reduce((sum, each) => sum + each, 0) }] as const
    })
    const rows = Array.from({ length: 12 }, (_, at) => darkIn(150, 396 + at, 60, 1))
    const dots = rows.toSorted((one, other) => Math.max(...other) - Math.max(...one))[0]!
    pictures.push({ lines: Object.fromEntries(across), dots: Math.max(...dots) - Math.min(...dots) })
  }
  await player.close()
  return pictures
}

const white = { kind: "solid", color: "#ffffff", opacity: 1 } as const
const shown = [{ kind: "image", asset: "white", fit: "fill", opacity: 1 } as const]
const round = [20, 20, 20, 20] as const
const cutOut = {
  picture: layer("picture", [100, 100, 200, 200], { fills: shown }),
  rounded: layer("rounded", [400, 100, 200, 200], { fills: shown, radius: round }),
  card: layer("card", [700, 100, 200, 200], {
    clip: true,
    radius: round,
    children: [layer("inside", [-50, -50, 300, 300], { fills: [white] })],
  }),
}

async function whitePicture() {
  const sheet = new OffscreenCanvas(500, 500)
  const pen = sheet.getContext("2d")!
  pen.fillStyle = "white"
  pen.fillRect(0, 0, 500, 500)
  return sheet.convertToBlob()
}

async function edges(frames: readonly number[]) {
  const shot: FlatShot = {
    ...shotOf("camera"),
    ground: { kind: "solid", color: "#000000", opacity: 1 },
    layers: Object.values(cutOut),
  }
  const player = await openFilm({
    film: { shape: "16:9", bpm: 120, fps: 30, material: [], shots: [shot] },
    canvas: document.querySelector("canvas")!,
    media: whitePicture,
  })
  const pen = new OffscreenCanvas(size.w, size.h).getContext("2d", { willReadFrequently: true })!
  const places: Record<string, number[]> = { picture: [], rounded: [], card: [] }
  for (const frame of frames) {
    pen.drawImage((await player.draw(shot, frame, { width: size.w, height: size.h }, 64))!, 0, 0)
    for (const [name, { box }] of Object.entries(cutOut)) {
      const { data } = pen.getImageData(box.x - 10, 200, 40, 1)
      places[name]!.push(data.filter((_, at) => at % 4 === 0).reduce((sum, each) => sum + each / 255, 0))
    }
  }
  await player.close()
  return places
}

async function finePicture() {
  const sheet = new OffscreenCanvas(500, 500)
  const pen = sheet.getContext("2d")!
  pen.fillStyle = "white"
  for (let at = 0; at < 500; at += 7) pen.fillRect(at, 0, 3, 500)
  return sheet.convertToBlob()
}

async function inCircle() {
  const oval = { kind: "ellipse" } as const
  const shot: FlatShot = {
    ...shotOf("camera"),
    camera: [],
    ground: { kind: "solid", color: "#000000", opacity: 1 },
    layers: [
      layer("square", [100, 100, 200, 200], { fills: shown }),
      layer("circle", [400, 100, 200, 200], { fills: shown, geometry: oval }),
    ],
  }
  const player = await openFilm({
    film: { shape: "16:9", bpm: 120, fps: 30, material: [], shots: [shot] },
    canvas: document.querySelector("canvas")!,
    media: finePicture,
  })
  const pen = new OffscreenCanvas(size.w, size.h).getContext("2d", { willReadFrequently: true })!
  pen.drawImage((await player.draw(shot, 0, { width: size.w, height: size.h }, 64))!, 0, 0)
  await player.close()
  const [square, circle] = [150, 450].map((left) => pen.getImageData(left, 150, 100, 100).data)
  return {
    shades: new Set(square).size,
    apart: Math.max(...Array.from(square!, (each, at) => Math.abs(each - circle![at]!))),
  }
}

export const lineTries = { seen, edges, inCircle }
Object.assign(window, { filmTries: lineTries })

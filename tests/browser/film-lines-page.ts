import type { Resolved } from "../../packages/doom/src/index.ts"
import type { FlatShot } from "../../packages/film/src/flat/shot.ts"
import { hexOf } from "../../packages/film/src/flat/hex.ts"
import { openTypeface } from "../../packages/film/src/flat/typeface.ts"
import { openFilm } from "../../packages/film/src/index.ts"
import { layer } from "../../packages/film/src/testing/flat-film.ts"
import { sampleFilm } from "../../packages/film/src/testing/sample-film.ts"

const size = { w: 960, h: 540 }
const paint = (shade: number) => ({ kind: "solid", color: hexOf([shade, shade, shade]), opacity: 1 }) as const
const [ink, white] = [paint(0), paint(255)]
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
  arrows: [],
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
type Mover = "nothing" | "camera" | "itself" | "join"

const shotOf = (mover: Mover): FlatShot => ({
  id: "thin",
  beats,
  size,
  ground: white,
  layers: [layer("all", [0, 0, size.w, size.h], { children: [...layers] })],
  camera:
    mover === "camera"
      ? [
          { at: 0, ...whole },
          { at: beats, ...whole, x: whole.x - pans.x, y: whole.y - pans.y, ease: "even" },
        ]
      : [],
  motion:
    mover === "itself"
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

async function opened(shots: readonly [FlatShot, ...FlatShot[]], media: () => Promise<Blob>) {
  const player = await openFilm({
    film: { ...sampleFilm({ bpm: 120, fps: 30 }), material: [], shots },
    canvas: document.querySelector("canvas")!,
    media,
  })
  const pen = new OffscreenCanvas(size.w, size.h).getContext("2d", { willReadFrequently: true })!
  const show = async (shot: FlatShot, frame: number) => {
    pen.drawImage((await player.draw(shot, frame, { width: size.w, height: size.h }, 64))!, 0, 0)
  }
  return { pen, show, close: () => player.close() }
}

async function seen(mover: Mover, frames: readonly number[]) {
  const shot = shotOf(mover)
  const first = { ...shotOf("nothing"), id: "first", beats: beats * 2 }
  const { pen, show, close } = await opened([first, shot], async () => new Blob())
  const darkIn = (x: number, y: number, w: number, h: number) => {
    const { data } = pen.getImageData(x, y, w, h)
    return Array.from({ length: w * h }, (_, at) => 255 - data[at * 4]!)
  }
  const pictures = []
  for (const frame of frames) {
    await show(shot, frame)
    const across = Object.entries(lines).map(([name, { x, y, down }]) => {
      const dark = down ? darkIn(x, y - 3, 1, 14) : darkIn(x - 3, y, 14, 1)
      return [name, { strongest: Math.max(...dark), ink: dark.reduce((sum, each) => sum + each, 0) }] as const
    })
    const rows = Array.from({ length: 12 }, (_, at) => darkIn(150, 396 + at, 60, 1))
    const dots = rows.toSorted((one, other) => Math.max(...other) - Math.max(...one))[0]!
    pictures.push({ lines: Object.fromEntries(across), dots: Math.max(...dots) - Math.min(...dots) })
  }
  await close()
  return pictures
}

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
    ground: ink,
    layers: Object.values(cutOut),
  }
  const { pen, show, close } = await opened([shot], whitePicture)
  const places: Record<string, number[]> = { picture: [], rounded: [], card: [] }
  for (const frame of frames) {
    await show(shot, frame)
    for (const [name, { box }] of Object.entries(cutOut)) {
      const { data } = pen.getImageData(box.x - 10, 200, 40, 1)
      places[name]!.push(data.filter((_, at) => at % 4 === 0).reduce((sum, each) => sum + each / 255, 0))
    }
  }
  await close()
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
    ground: ink,
    layers: [
      layer("square", [100, 100, 200, 200], { fills: shown }),
      layer("circle", [400, 100, 200, 200], { fills: shown, geometry: oval }),
    ],
  }
  const { pen, show, close } = await opened([shot], finePicture)
  await show(shot, 0)
  await close()
  const [square, circle] = [150, 450].map((left) => pen.getImageData(left, 150, 100, 100).data)
  return {
    shades: new Set(square).size,
    apart: Math.max(...Array.from(square!, (each, at) => Math.abs(each - circle![at]!))),
  }
}

async function darkPicture(hole: boolean) {
  const sheet = new OffscreenCanvas(500, 500)
  const pen = sheet.getContext("2d")!
  pen.fillRect(0, 0, 500, 500)
  if (hole) pen.clearRect(200, 200, 100, 100)
  return sheet.convertToBlob()
}

async function brightestInCard(hole: boolean) {
  const shot: FlatShot = {
    ...shotOf("camera"),
    ground: ink,
    layers: [
      layer("card", [100, 100, 300, 300], {
        clip: true,
        radius: round,
        fills: [white],
        children: [layer("screen", [0, 0, 300, 300], { fills: shown, radius: round })],
      }),
    ],
  }
  const { pen, show, close } = await opened([shot], async () => darkPicture(hole))
  const found = []
  for (const frame of [20, 33, 46]) {
    await show(shot, frame)
    found.push(
      pen.getImageData(80, 80, 340, 340).data.reduce((most, each, at) => (at % 4 ? most : Math.max(most, each)), 0),
    )
  }
  await close()
  return Math.max(...found)
}

const tools = {
  sheet: (width: number, height: number) => new OffscreenCanvas(width, height),
  path: (d?: string) => new Path2D(d),
}

async function painted(
  shot: FlatShot,
  during: { readonly open: number; readonly close: number; readonly most: number },
) {
  const { painterOf } = await import("../../packages/film/src/flat/painter.ts")
  const assets = { typeface: await openTypeface(new Map()), pictures: () => undefined, icons: () => undefined }
  const pen = new OffscreenCanvas(size.w, size.h).getContext("2d")!
  painterOf(shot, tools, assets).draw(pen, { width: size.w, height: size.h }, during)
  return pen
}

async function softPixels(most: number) {
  const shot: FlatShot = { ...shotOf("camera"), camera: [], ground: ink, layers: [cutOut.card] }
  const pen = await painted(shot, { open: 1, close: 1.02, most })
  const { x, y } = cutOut.card.box
  return pen.getImageData(x, y, 20, 20).data.filter((each, at) => at % 4 === 0 && each > 0 && each < 255).length
}

const red = { kind: "solid", color: hexOf([255, 0, 0]), opacity: 1 } as const

async function groundThroughCard(how: "slides" | "turned") {
  const box = [0, 0, 300, 300] as const
  const top = [40, 40, 0, 0] as const
  const screen =
    how === "slides"
      ? layer("screen", box, { fills: [white] })
      : layer("screen", box, {
          fills: [white],
          radius: top,
          box: { x: 0, y: 0, w: 300, h: 300, rotation: 180, flipH: false, flipV: false },
        })
  const shot: FlatShot = {
    ...shotOf("camera"),
    camera: [],
    ground: red,
    layers: [
      layer("card", [100, 100, 300, 300], {
        clip: true,
        fills: [white],
        ...(how === "turned" && { radius: top }),
        children: [screen],
      }),
    ],
    motion:
      how === "slides"
        ? {
            screen: [
              {
                keys: [
                  { at: 1, x: 0 },
                  { at: 1.5, x: 300, ease: "even" },
                ],
              },
            ],
          }
        : {},
  }
  let most = 0
  for (const middle of [0.98, 1, 1.02, 1.04]) {
    const pen = await painted(shot, { open: middle - 0.04, close: middle + 0.04, most: 64 })
    for (const [x, y] of [
      [104, 250],
      [102, 398],
      [397, 397],
    ] as const)
      most = Math.max(most, 255 - pen.getImageData(x, y, 1, 1).data[1]!)
  }
  return most
}

export const lineTries = { seen, edges, inCircle, brightestInCard, softPixels, groundThroughCard }
Object.assign(window, { filmTries: lineTries })

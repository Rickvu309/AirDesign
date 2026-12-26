import type { Resolved, ResolvedPaint } from "@airdesign/doom"
import type { Film, FilmShot } from "../film.js"
import type { FlatShot } from "../flat/shot.js"
import type { Typeface } from "../flat/type-pieces.js"
import { laidText } from "./laid-text.js"
import { sampleFilm } from "./sample-film.js"
import { hexOf } from "../flat/hex.js"

const solid = (color: `#${string}`): ResolvedPaint => ({ kind: "solid", color, opacity: 1 })
const size = { w: 1920, h: 1080 }
const whole = { x: 960, y: 540, w: 1920 }

export function layer(
  id: string,
  [x, y, w, h]: readonly [number, number, number, number],
  more: Partial<Resolved> = {},
): Resolved {
  return {
    id,
    type: "frame",
    box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
    opacity: 1,
    fills: [],
    strokes: [],
    stroke: null,
    radius: [0, 0, 0, 0],
    effects: [],
    geometry: null,
    text: null,
    clip: false,
    mask: false,
    children: [],
    ...more,
  }
}

function placed(node: Resolved, x: number, y: number): Resolved {
  return { ...node, box: { ...node.box, x, y, rotation: 0, flipH: false, flipV: false } }
}

export function buttonAndCard(typeface: Typeface): readonly [FlatShot, FlatShot] {
  const words = (id: string, said: string, points: number, color: `#${string}`, wide: number) =>
    laidText(typeface, [[said]], { id, size: points, color, wide, align: "center" })
  const button = layer("send", [140, 660, 330, 110], {
    fills: [solid(hexOf([255, 90, 31]))],
    radius: [55, 55, 55, 55],
    children: [placed(words("says", "Ship it", 46, hexOf([255, 255, 255]), 330), 0, 28)],
  })
  const card = layer("card", [580, 230, 760, 560], {
    fills: [solid(hexOf([255, 255, 255]))],
    radius: [36, 36, 36, 36],
    children: [placed(words("named", "Friday release", 60, hexOf([28, 27, 25]), 760), 0, 60)],
  })
  const ground = solid(hexOf([220, 210, 190]))
  return [
    {
      id: "press",
      beats: 3,
      size,
      ground,
      layers: [placed(words("title", "On Friday", 150, hexOf([28, 27, 25]), 900), 140, 300), button],
      camera: [
        { at: 0, ...whole },
        { at: 1, x: 420, y: 640, w: 1100, ease: "soft" },
      ],
      motion: {
        send: [
          {
            keys: [
              { at: 2, scale: 1 },
              { at: 2.2, scale: 0.93, ease: "snappy" },
              { at: 2.6, scale: 1, ease: "snappy" },
            ],
          },
        ],
      },
    },
    {
      id: "listed",
      beats: 3,
      size,
      ground,
      layers: [card],
      camera: [{ at: 0, ...whole }],
      motion: {},
      same: { pairs: [["send", "card"]], beats: 1.2, ease: "heavy" },
    },
  ]
}

export const flatFilm = (typeface: Typeface): Film<FilmShot> => ({
  ...sampleFilm({ bpm: 120 }),
  shots: buttonAndCard(typeface),
  material: [],
})

export const liftedPicture = (): Film<FilmShot> => ({
  ...sampleFilm({ bpm: 120 }),
  shots: [
    {
      id: "lifted",
      beats: 1,
      size,
      ground: solid(hexOf([220, 210, 190])),
      layers: [
        layer("sticker", [760, 240, 400, 400], {
          fills: [{ kind: "image", asset: "sticker", fit: "fill", opacity: 1 }],
        }),
      ],
      camera: [{ at: 0, ...whole }],
      motion: { sticker: [{ keys: [{ at: 0, lift: 60 }] }] },
    },
  ],
  material: [],
})

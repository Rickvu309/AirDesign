import type { Resolved, ResolvedPaint } from "@airdesign/doom"
import type { Film, FilmShot } from "../film.js"
import type { FlatShot, Key } from "../flat/shot.js"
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
      same: { pairs: [{ from: "send", to: "card" }], beats: 1.2, ease: "heavy" },
    },
  ]
}

export const flatFilm = (typeface: Typeface): Film<FilmShot> => ({
  ...sampleFilm({ bpm: 120 }),
  shots: buttonAndCard(typeface),
  material: [],
})

export function joinedFilm(typeface: Typeface, join: FlatShot["join"]): Film<FilmShot> {
  const [first, { same: _, ...second }] = buttonAndCard(typeface)
  const ground = solid(hexOf([35, 57, 91]))
  const shots = [first, { ...second, ground, ...(join === undefined ? {} : { join }) }] as const
  return { ...sampleFilm({ bpm: 120 }), shots, material: [] }
}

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

export const manyCarried = (typeface: Typeface): Film<FilmShot> => {
  const [{ layers }, { layers: arriving, same: _, ...second }] = buttonAndCard(typeface)
  const say = (id: string, said: string, points: number, wide: number, x: number, y: number) =>
    placed(laidText(typeface, [[said]], { id, size: points, wide, color: hexOf([28, 27, 25]) }), x, y)
  const tile = (id: string, area: readonly [number, number, number, number], more: Partial<Resolved> = {}) =>
    layer(id, area, { fills: [solid(hexOf([40, 90, 200]))], radius: [20, 20, 20, 20], ...more })
  const first: FlatShot = {
    ...second,
    id: "many",
    ground: null,
    layers: [
      tile("far", [1300, 120, 300, 200]),
      tile("faint", [1500, 700, 200, 200], { opacity: 0.5 }),
      say("day", "Monday", 110, 1200, 120, 120),
      say("same", "Kept", 90, 1200, 120, 420),
      layers.at(-1)!,
    ],
    depth: { far: 0.5 },
    camera: [{ at: 0, x: 1000, y: 560, w: 1700 }],
    motion: {
      faint: [
        {
          keys: [
            { at: 0, w: 200 },
            { at: 1, w: 320 },
          ],
        },
      ],
    },
  }
  const group = layer("group", [700, 80, 1100, 200], {
    children: [say("next", "Friday", 60, 500, 40, 30), say("stays", "Kept", 60, 400, 600, 30)],
  })
  const then: FlatShot = {
    ...second,
    layers: [...arriving, group, tile("near", [200, 800, 500, 120], { radius: [0, 0, 20, 20] })],
    motion: {
      card: [
        {
          by: "child",
          each: 0.2,
          keys: [
            { at: 0, y: 30 },
            { at: 0.6, y: 0 },
          ],
        },
      ],
    },
    same: {
      pairs: [
        { from: "says", to: "named" },
        { from: "send", to: "card" },
        { from: "day", to: "next" },
        { from: "same", to: "stays" },
        { from: "faint", to: "near" },
      ],
      beats: 1.2,
      ease: "heavy",
    },
  }
  return { ...sampleFilm({ bpm: 120 }), shots: [first, then], material: [] }
}

export const halfSeen = (): Film<FilmShot> => ({
  ...sampleFilm({ bpm: 120 }),
  shots: [
    {
      id: "half",
      beats: 3,
      size,
      ground: solid(hexOf([220, 210, 190])),
      layers: [
        layer("pair", [300, 300, 1300, 400], {
          opacity: 0.5,
          children: [
            layer("stays", [0, 0, 600, 400], { fills: [solid(hexOf([28, 27, 25]))] }),
            layer("goes", [500, 100, 600, 200], { fills: [solid(hexOf([28, 27, 25]))] }),
          ],
        }),
      ],
      camera: [{ at: 0, ...whole }],
      motion: {
        goes: [
          {
            keys: [
              { at: 0, x: 0 },
              { at: 2, x: 200, ease: "even" },
            ],
          },
        ],
      },
    },
  ],
  material: [],
})

export const takenOut = (): Film<FilmShot> => ({
  ...sampleFilm({ bpm: 120 }),
  shots: [
    {
      id: "taken",
      beats: 3,
      size,
      ground: solid(hexOf([220, 210, 190])),
      layers: [
        layer("list", [150, 150, 450, 600], {
          clip: true,
          fills: [solid(hexOf([255, 255, 255]))],
          children: [layer("row", [30, 30, 390, 240], { fills: [solid(hexOf([40, 90, 200]))] })],
        }),
        layer("tip", [1500, 900, 60, 60], { fills: [solid(hexOf([28, 27, 25]))] }),
      ],
      camera: [{ at: 0, ...whole }],
      motion: {
        row: [
          {
            keys: [
              { at: 1, x: 0 },
              { at: 2, x: 900 },
            ],
          },
        ],
        tip: [
          {
            keys: [
              { at: 0, x: 0, y: 0 },
              { at: 0.8, on: { layer: "row", x: 0.5, y: 0.5 } },
            ],
          },
        ],
      },
      out: [{ layer: "row", from: 1 }],
    },
  ],
  material: [],
})

export function fastLetters(typeface: Typeface, mask: 0 | 1): FlatShot {
  const said = laidText(typeface, [["ill till"]], { id: "said", size: 300, color: hexOf([28, 27, 25]), wide: 1700 })
  const keys = [
    { at: 0.8, x: 2400, mask },
    { at: 1.2, x: 0, mask, ease: "even" as const },
  ]
  return {
    id: "fast",
    beats: 2,
    size,
    ground: solid(hexOf([255, 255, 255])),
    layers: [placed(said, 120, 300)],
    camera: [{ at: 0, ...whole }],
    motion: { said: [{ by: "letter", each: 0.02, keys }] },
  }
}

export const shrinkingInGroup = (): FlatShot => ({
  id: "shrinks",
  beats: 2,
  size,
  ground: solid(hexOf([255, 255, 255])),
  layers: [
    layer("group", [200, 200, 1200, 400], {
      opacity: 0.5,
      children: [
        layer("bar", [0, 0, 1200, 400], { fills: [solid(hexOf([0, 0, 0]))] }),
        layer("tag", [0, 420, 60, 60], { fills: [solid(hexOf([0, 0, 0]))] }),
      ],
    }),
  ],
  camera: [{ at: 0, ...whole }],
  motion: {
    bar: [
      {
        keys: [
          { at: 0.9, w: 1200 },
          { at: 1.1, w: 200, ease: "even" },
        ],
      },
    ],
  },
})

export const movingGrounds = (): Film<FilmShot> => {
  const [cream, sand, peach] = [hexOf([244, 241, 234]), hexOf([241, 227, 207]), hexOf([247, 181, 139])]
  const blue = hexOf([26, 92, 255])
  const flows = { kind: "moving", look: "flow", side: "right", colors: [cream, sand, peach] } as const
  const bare = { beats: 3, size, layers: [], motion: {}, camera: [{ at: 0, ...whole }] }
  return {
    ...sampleFilm({ bpm: 120 }),
    shots: [
      { ...bare, id: "flows", ground: flows },
      {
        ...bare,
        id: "turns",
        ground: {
          ...flows,
          turns: [{ at: 1, beats: 1, ease: "even", colors: [blue], from: { x: 240, y: 440, w: 300, h: 100 } }],
        },
      },
      {
        ...bare,
        id: "answers",
        ground: { kind: "moving", look: "dots", colors: [cream, sand, blue], waves: [{ at: 1, x: 960, y: 540 }] },
      },
    ],
    material: [],
  }
}

export const joinedGrounds = (): Film<FilmShot> => {
  const [flows] = movingGrounds().shots as readonly [FlatShot, ...FilmShot[]]
  const [cream, blue] = [hexOf([244, 241, 234]), hexOf([26, 92, 255])]
  const from = { x: 900, y: 490, w: 120, h: 100 }
  const grows = { at: -0.1, beats: 1, ease: "even", colors: [blue], from } as const
  const dotted = { ...flows, ground: { kind: "moving", look: "dots", colors: [cream, blue, blue] } } as const
  const seenFrom = (x: number) => [{ at: 0, ...whole, x: whole.x + x }]
  return {
    ...movingGrounds(),
    shots: [
      flows,
      {
        ...flows,
        id: "pushed",
        ground: { kind: "moving", look: "plain", colors: [cream], turns: [grows] },
        join: { how: "push", beats: 1, ease: "even" },
      },
      { ...flows, id: "again" },
      { ...flows, id: "carried", same: { pairs: [], beats: 1, ease: "even" } },
      { ...dotted, id: "dotted" },
      { ...dotted, id: "beside", camera: seenFrom(5.5 * (1080 / 22)) },
      { ...dotted, id: "further", camera: seenFrom(11 * (1080 / 22)) },
      {
        ...flows,
        id: "late",
        ground: {
          kind: "moving",
          look: "plain",
          colors: [cream],
          turns: [{ at: 1, beats: 1, ease: "cut", colors: [blue] }],
        },
      },
    ],
  }
}

const dark = solid(hexOf([28, 27, 25]))

const barFilm = (keys: readonly Key[]): Film<FilmShot> => ({
  ...sampleFilm({ bpm: 120 }),
  shots: [
    {
      id: "bar",
      beats: 4,
      size,
      ground: solid(hexOf([255, 255, 255])),
      layers: [layer("bar", [0, 0, 1920, 1080], { fills: [dark] })],
      camera: [{ at: 0, ...whole }],
      motion: {
        bar: [
          {
            keys,
          },
        ],
      },
    },
  ],
  material: [],
})

export const growingBar = () =>
  barFilm([
    { at: 0, x: -1920 },
    { at: 4, x: 0, ease: "even" },
  ])

export const pausingBar = () =>
  barFilm([
    { at: 0, x: -1920 },
    { at: 1, x: -960, ease: "even" },
    { at: 3, x: -960 },
    { at: 4, x: 0, ease: "even" },
  ])

export const playingFilm = (): Film<FilmShot> => ({
  ...sampleFilm({ bpm: 120 }),
  shots: [
    {
      id: "plays",
      beats: 6,
      size,
      ground: solid(hexOf([255, 255, 255])),
      layers: [
        layer("rec", [480, 270, 960, 540], { fills: [{ kind: "image", asset: "recording", fit: "fill", opacity: 1 }] }),
      ],
      camera: [{ at: 0, ...whole }],
      motion: {
        rec: [
          {
            keys: [
              { at: 0, speed: 1 },
              { at: 2, speed: 1 },
              { at: 2, speed: 0 },
              { at: 4, speed: 0 },
              { at: 4, speed: 2 },
            ],
          },
        ],
      },
      plays: { rec: { from: 0.2, hold: true } },
    },
  ],
  material: [],
})

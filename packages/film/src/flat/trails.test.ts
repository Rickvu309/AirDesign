import { beforeAll, expect, it } from "vitest"
import { geistFace, laidText } from "../testing/laid-text.js"
import { by } from "./geometry.js"
import { moverOf } from "./motion.js"
import type { Track } from "./shot.js"
import { trailer } from "./trails.js"
import type { Typeface } from "./type-pieces.js"
import { typePieces } from "./type/pieces.js"

let face: Typeface
beforeAll(async () => {
  face = await geistFace()
})

const moment = { open: 0.4, close: 0.6, most: 8 }

function trailsOf(track: Track) {
  const laid = laidText(face, [["one two"]])
  const layer = { ...laid, box: { ...laid.box, rotation: 0, flipH: false, flipV: false } }
  const mover = moverOf({ layers: [layer], motion: { [layer.id]: [track] } })
  const piecesOf = (node: typeof layer, beat: number) => typePieces(node, mover, face, beat)
  return trailer({ mover, piecesOf })(layer, (beat) => by(beat * 100, 0), moment)
}

const across = (trails: NonNullable<ReturnType<typeof trailsOf>>, at: number) =>
  trails(at)(moment.close)[4] - trails(at)(moment.open)[4]

it("follows each word along its own way, on top of the camera's", () => {
  const trails = trailsOf({
    by: "word",
    each: 0.6,
    keys: [
      { at: 0, x: 0 },
      { at: 1, x: 500, ease: "even" },
    ],
  })!
  expect(across(trails, 0)).toBeCloseTo(120, 3)
  expect(across(trails, 1)).toBeCloseTo(20, 3)
})

it("gives up when letters drawn together go different ways, or their number changes", () => {
  const landing: Track = {
    by: "word",
    each: 0.02,
    keys: [
      { at: 0, x: -300 },
      { at: 0.45, x: 0, ease: "even" },
    ],
  }
  expect(trailsOf(landing)).toBeNull()
  expect(
    trailsOf({
      keys: [
        { at: 0.4, typed: 0 },
        { at: 0.6, typed: 1, ease: "even" },
      ],
    }),
  ).toBeNull()
})

it("leaves letters that come out of nothing, fade fast or are squeezed to the exact drawing", () => {
  for (const from of [{ scale: 0 }, { opacity: 0 }, { blur: 30 }, { scaleX: 0.2 }]) {
    const { scale = 1, opacity = 1, blur = 0, scaleX = 1 } = from
    const keys = [
      { at: 0.4, x: 300, scale, opacity, blur, scaleX },
      { at: 0.7, x: 0, scale: 1, opacity: 1, blur: 0, scaleX: 1, ease: "even" as const },
    ]
    expect(trailsOf({ by: "letter", keys }), JSON.stringify(from)).toBeNull()
  }
})

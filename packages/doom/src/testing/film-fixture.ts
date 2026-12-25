import { type Film, type NodeId, orderKeyBetween, type Shot, type Write } from "../model/index.js"
import { box, hex } from "./sample-deck.js"

export const filmMediaId = (digit: string): string => digit.repeat(64)
const camera = { az: 0, el: 10, far: 4, mm: 50, x: 0, y: 0, roll: 0 }
const actor = (cast: string): Shot["actors"][number] => ({
  cast,
  form: "solid",
  clone: { n: 1, how: "one", gap: 1, word: "", dress: 0 },
  move: { how: "spin", amount: 1, every: 4 },
  ...{ size: 1, turn: 0, tilt: 0, x: 0, y: 0, at: 0 },
})

export const filmShot = (...casts: string[]): Shot => ({
  beats: 4,
  actors: casts.map(actor),
  camera: { from: camera, to: camera, ease: "push" },
  ground: hex(7),
  floor: true,
  word: { text: "KITE", place: "behind", size: 0.9, ink: hex(9) },
  light: { az: -38, el: 48, hard: 0.7 },
  sound: "hit",
})

export const filmMaterial = (digit: string): Extract<Film["material.kite"], object> => ({
  name: "Kite",
  from: { media: filmMediaId(digit) },
  thick: 0.3,
  colors: [hex(1)],
})

export const shotWrites = (row: NodeId, slide: NodeId, block: NodeId, shot: unknown): Write[] => [
  { node: slide, prop: "type", value: "slide" },
  { node: slide, prop: "parent", value: { id: row, at: orderKeyBetween(null, null) } },
  { node: block, prop: "type", value: "frame" },
  { node: block, prop: "parent", value: { id: slide, at: orderKeyBetween(null, null) } },
  { node: block, prop: "box", value: box(0) },
  { node: block, prop: "origin", value: { block: "film/shot", props: shot } },
]

import type { Actor, Film, Shot } from "../film.js"

const still = { az: 0, el: 10, far: 4, mm: 50, x: 0, y: 0, roll: 0 }

export const sampleActor = (changes: Partial<Actor> = {}): Actor => ({
  cast: "ball",
  form: "solid",
  clone: { n: 1, how: "one", gap: 1, word: "", dress: 0 },
  move: { how: "still", amount: 1, every: 1 },
  size: 1,
  turn: 0,
  tilt: 0,
  x: 0,
  y: 0,
  at: 0,
  ...changes,
})

export const sampleShot = (changes: Partial<Shot> = {}): Shot => ({
  id: "shot",
  beats: 4,
  actors: [sampleActor()],
  camera: { from: still, to: { ...still, az: 20 }, ease: "glide" },
  ground: "rgb(134, 190, 232)",
  floor: false,
  word: { text: "", place: "none", size: 1, ink: "white" },
  light: { az: -40, el: 45, hard: 0.7 },
  ...changes,
})

export const sampleFilm = (changes: Partial<Film> = {}): Film => ({
  shape: "16:9",
  bpm: 124,
  fps: 24,
  shots: [sampleShot()],
  material: [{ id: "ball", from: { media: "ball-picture" }, thick: 0.9, colors: ["rgb(255, 107, 26)"] }],
  ...changes,
})

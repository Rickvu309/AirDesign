import { samplePictures } from "./sample-pictures.js"

const samples: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "picture-with-caption": { picture: samplePictures["rotterdam-ship-at-night.jpg"] },
}

export const sampleOf = (block: string): Readonly<Record<string, unknown>> => samples[block] ?? {}

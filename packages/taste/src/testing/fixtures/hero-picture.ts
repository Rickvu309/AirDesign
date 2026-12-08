import type { Fixture } from "../fixture.js"
import { samplePictures } from "../sample-pictures.js"

export const heroPicture = {
  sample: { picture: samplePictures["hamburg-terminal-at-night.jpg"] },
  parts: ["picture-mask", "header", "kicker"],
} satisfies Fixture

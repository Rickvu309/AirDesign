import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const heroPicture = {
  sample: { picture: samplePictures["hamburg-terminal-at-night.jpg"] },
  parts: ["picture-mask", "header", "kicker"],
} satisfies Fixture

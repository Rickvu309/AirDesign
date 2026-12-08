import type { Fixture } from "../fixture.js"
import { samplePictures } from "../sample-pictures.js"

export const numberWithPicture = {
  sample: { picture: samplePictures["straddle-carrier.jpg"] },
  parts: ["big-number", "label", "picture-mask", "caption"],
} satisfies Fixture

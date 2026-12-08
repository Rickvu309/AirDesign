import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const numberWithPicture = {
  sample: { picture: samplePictures["straddle-carrier.jpg"] },
  parts: ["big-number", "label", "picture-mask", "caption"],
} satisfies Fixture

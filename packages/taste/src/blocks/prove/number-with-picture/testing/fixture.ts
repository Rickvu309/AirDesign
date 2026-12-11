import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const numberWithPicture = {
  sample: {
    picture: samplePictures["salt-marsh.jpg"],
    figures: [{ figure: "38%", label: "of our shoreline is now held by restored salt marsh, up from 21% in 2019" }],
    credit: "Photo: Z3lvs, CC0, via Wikimedia Commons",
  },
  parts: ["big-number", "label", "picture-mask", "caption"],
} satisfies Fixture

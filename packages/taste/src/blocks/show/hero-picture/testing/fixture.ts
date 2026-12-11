import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const heroPicture = {
  sample: {
    picture: samplePictures["groynes-at-dusk.jpg"],
    kicker: "Coastal survey",
    headline: "The groynes still hold the beach",
  },
  parts: ["picture-mask", "header", "kicker"],
} satisfies Fixture

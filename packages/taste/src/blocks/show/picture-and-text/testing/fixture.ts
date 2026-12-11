import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const pictureAndText = {
  sample: {
    picture: samplePictures["lighthouse-at-dusk.jpg"],
    header: "The light still marks the breakwater",
    points: [
      "It stands on the last rocks of the breakwater.",
      "Its lamp is already lit at dusk.",
      "Open water lies all around it.",
    ],
  },
  parts: ["picture-mask", "header", "list-item", "caption"],
  deviations: {
    caption: "The points beside the picture explain what it shows.",
  },
} satisfies Fixture

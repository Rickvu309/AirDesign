import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const pictureAndText = {
  sample: {
    picture: samplePictures["rock-breakwater.jpg"],
    header: "The breakwater shelters the harbour mouth",
    points: [
      "One rock arm runs out from the shore.",
      "A beacon marks its seaward end.",
      "The water behind it lies calm.",
    ],
  },
  parts: ["picture-mask", "header", "list-item", "caption"],
  deviations: {
    caption: "The points beside the picture explain what it shows.",
  },
} satisfies Fixture

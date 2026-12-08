import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const pictureAndText = {
  sample: { picture: samplePictures["koper-container-ship.jpg"] },
  parts: ["picture-mask", "header", "list-item", "caption"],
  deviations: {
    caption: "The points beside the picture explain what it shows.",
  },
} satisfies Fixture

import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const figurePanels = {
  sample: {
    panels: [
      {
        picture: samplePictures["coastal-temperature.png"],
        caption: "Average land surface temperature (°C).",
      },
      { picture: samplePictures["coastal-canopy.png"], caption: "Tree canopy coverage (% of land area)." },
    ],
  },
  parts: ["tile", "picture-mask", "marker-number", "caption"],
} satisfies Fixture

import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const annotatedPicture = {
  sample: {
    picture: samplePictures["perseverance-three-forks.jpg"],
    aspect: 1440 / 1354,
    title: "Perseverance is beside the Atsah sample tube",
    notes: [
      { text: "Mast camera", x: 592 / 1440, y: 138.5 / 1354 },
      { text: "Middle wheel", x: 1160 / 1440, y: 907.5 / 1354 },
      { text: "Atsah sample tube", x: 279 / 1440, y: 1259.5 / 1354 },
    ],
    caption: "Three Forks (NASA/JPL-Caltech/MSSS)",
  },
  parts: ["picture-mask", "callout", "leader-line", "marker-number"],
} satisfies Fixture

import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const pictureGrid = {
  sample: {
    tiles: [
      { picture: samplePictures["ship-to-shore-crane.jpg"], label: "Ship-to-shore crane" },
      { picture: samplePictures["straddle-carrier.jpg"], label: "Straddle carrier" },
      { picture: samplePictures["reach-stacker.jpg"], label: "Reach stacker" },
      { picture: samplePictures["yard-tractor.jpg"], label: "Yard tractor" },
    ],
  },
  parts: ["tile", "picture-mask", "caption"],
} satisfies Fixture

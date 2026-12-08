import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const storyboard = {
  sample: {
    title: "A port crew moves a container from ship to gate",
    scenes: [
      { picture: samplePictures["ship-to-shore-crane.jpg"], caption: "The quay crane lifts the container ashore" },
      { picture: samplePictures["straddle-carrier.jpg"], caption: "A carrier moves it to the yard" },
      { picture: samplePictures["reach-stacker.jpg"], caption: "A stacker lifts it into storage" },
      { picture: samplePictures["zeebrugge-container-tractor.jpg"], caption: "A tractor takes it to the gate" },
    ],
  },
  parts: ["tile", "picture-mask", "caption", "marker-number"],
} satisfies Fixture

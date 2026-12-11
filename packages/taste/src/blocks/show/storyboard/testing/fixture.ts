import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const storyboard = {
  sample: {
    title: "A storm tide meets the coast's four defences",
    scenes: [
      { picture: samplePictures["concrete-armour.jpg"], caption: "Concrete armour breaks the first waves" },
      { picture: samplePictures["salt-marsh.jpg"], caption: "The salt marsh soaks up the surge" },
      { picture: samplePictures["grass-dunes.jpg"], caption: "The dunes stop what is left" },
      { picture: samplePictures["cliff-beach.jpg"], caption: "The cliff gives sand back to the beach" },
    ],
  },
  parts: ["tile", "picture-mask", "caption", "marker-number"],
} satisfies Fixture

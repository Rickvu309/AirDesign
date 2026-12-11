import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const storyboard = {
  sample: {
    title: "A storm tide meets the coast's four defences",
    scenes: [
      { picture: samplePictures["concrete-armour.jpg"], caption: "Concrete armour breaks the storm tide" },
      { picture: samplePictures["salt-marsh.jpg"], caption: "Next, the salt marsh soaks it up" },
      { picture: samplePictures["grass-dunes.jpg"], caption: "The dunes stop what is left of it" },
      { picture: samplePictures["cliff-beach.jpg"], caption: "Then the cliff gives sand back" },
    ],
  },
  parts: ["tile", "picture-mask", "caption", "marker-number"],
} satisfies Fixture

import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const storyboard = {
  sample: {
    title: "A storm tide meets the coast's four defences",
    scenes: [
      { picture: samplePictures["concrete-armour.jpg"], caption: "Concrete blocks break the storm tide first" },
      { picture: samplePictures["salt-marsh.jpg"], caption: "The salt marsh soaks up the storm tide" },
      { picture: samplePictures["grass-dunes.jpg"], caption: "The dunes stop what is left of the storm tide" },
      { picture: samplePictures["cliff-beach.jpg"], caption: "After the storm tide, the cliff gives sand back" },
    ],
  },
  parts: ["tile", "picture-mask", "caption", "marker-number"],
} satisfies Fixture

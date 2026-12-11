import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const pictureGrid = {
  sample: {
    title: "Four defences hold the coast",
    tiles: [
      { picture: samplePictures["concrete-armour.jpg"], label: "Concrete armour" },
      { picture: samplePictures["salt-marsh.jpg"], label: "Salt marsh" },
      { picture: samplePictures["grass-dunes.jpg"], label: "Dunes" },
      { picture: samplePictures["groynes-in-surf.jpg"], label: "Timber groynes" },
    ],
  },
  parts: ["tile", "picture-mask", "caption"],
} satisfies Fixture

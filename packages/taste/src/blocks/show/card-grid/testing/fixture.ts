import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const cardGrid = {
  sample: {
    title: "Four defences hold the coast against the sea",
    cards: [
      {
        picture: samplePictures["concrete-armour.jpg"],
        title: "Concrete armour",
        line: "Breaks each wave before it reaches the shore.",
      },
      {
        picture: samplePictures["salt-marsh.jpg"],
        title: "Salt marsh",
        line: "Slows the water and traps the silt.",
      },
      {
        picture: samplePictures["grass-dunes.jpg"],
        title: "Dunes",
        line: "Hold back the surge on open beaches.",
      },
      {
        picture: samplePictures["groynes-in-surf.jpg"],
        title: "Timber groynes",
        line: "Stop the current carrying sand away.",
      },
    ],
  },
  parts: ["card", "picture-mask", "header", "caption", "tag"],
  deviations: {
    tag: "Each card gives one example with a title and a short line of explanation.",
  },
} satisfies Fixture

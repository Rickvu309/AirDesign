import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const pictureWithCaption = {
  sample: {
    title: "The CMA CGM Tosca at dusk",
    picture: samplePictures["rotterdam-ship-at-night.jpg"],
    caption:
      "The CMA CGM Tosca loads under floodlit cranes at dusk in the Port of Rotterdam, 29 January 2006. Photo: Alf van Beem, Wikimedia Commons, CC0.",
  },
  parts: ["picture-mask", "caption"],
} satisfies Fixture

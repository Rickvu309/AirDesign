import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const pictureWithCaption = {
  sample: {
    title: "The breakwater light at dusk",
    picture: samplePictures["lighthouse-at-dusk.jpg"],
    caption:
      "A lighthouse stands on the end of a rock breakwater at dusk in Delaware Bay, 12 November 2014. Photo: William Spinrad Jr., Wikimedia Commons, CC0.",
  },
  parts: ["picture-mask", "caption"],
} satisfies Fixture

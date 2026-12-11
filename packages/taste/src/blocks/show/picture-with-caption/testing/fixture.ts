import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const pictureWithCaption = {
  sample: {
    title: "The harbour breakwater in late light",
    picture: samplePictures["rock-breakwater.jpg"],
    caption:
      "A rock breakwater with a small beacon guards the harbour entrance in the bay of Chacachacare, Margarita Island, 24 May 2013. Photo: Wilfredo Rodríguez, Wikimedia Commons, CC0.",
  },
  parts: ["picture-mask", "caption"],
} satisfies Fixture

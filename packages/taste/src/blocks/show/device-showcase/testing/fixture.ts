import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const deviceShowcase = {
  sample: {
    screens: [
      { picture: samplePictures["airdesign-home.png"], label: "Find the deck" },
      { picture: samplePictures["airdesign-editor.png"], label: "Edit the slides" },
      { picture: samplePictures["airdesign-present.jpg"], label: "Present the deck" },
    ],
  },
  parts: ["device-frame", "picture-mask", "caption"],
} satisfies Fixture

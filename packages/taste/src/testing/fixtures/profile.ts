import type { Fixture } from "../fixture.js"
import { samplePictures } from "../sample-pictures.js"

export const profile = {
  sample: { picture: samplePictures["artemis-ii-koch.jpg"] },
  parts: ["avatar", "header", "key-value-pair", "list-item"],
  deviations: {
    "list-item": "Each fact has its own label and value.",
  },
} satisfies Fixture

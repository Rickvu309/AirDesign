import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const profile = {
  sample: { picture: samplePictures["artemis-ii-koch.jpg"] },
  parts: ["avatar", "header", "key-value-pair", "list-item"],
  deviations: {
    "list-item": "Each fact has its own label and value.",
  },
} satisfies Fixture

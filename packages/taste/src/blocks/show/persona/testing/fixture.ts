import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const persona = {
  sample: { picture: samplePictures["warehouse-dispatcher.jpg"] },
  parts: ["avatar", "header", "key-value-pair", "list-item", "tag"],
  deviations: {
    "key-value-pair": "The role and context introduce the persona, followed by named lists of goals and frustrations.",
  },
} satisfies Fixture

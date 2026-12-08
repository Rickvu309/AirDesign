import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const documentExcerpt = {
  sample: { picture: samplePictures["constitution-senate-manual-p569.png"] },
  parts: ["picture-mask", "highlight", "callout", "leader-line"],
} satisfies Fixture

import type { Fixture } from "../fixture.js"
import { samplePictures } from "../sample-pictures.js"

export const documentExcerpt = {
  sample: { picture: samplePictures["constitution-senate-manual-p569.png"] },
  parts: ["picture-mask", "highlight", "callout", "leader-line"],
} satisfies Fixture

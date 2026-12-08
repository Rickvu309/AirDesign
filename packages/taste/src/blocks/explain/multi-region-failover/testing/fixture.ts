import type { Fixture } from "../../../../testing/fixture.js"
import { multiRegionFailoverPoster } from "./poster-sample.js"

export const multiRegionFailover = {
  fixtureVariants: { poster: multiRegionFailoverPoster },
} satisfies Fixture

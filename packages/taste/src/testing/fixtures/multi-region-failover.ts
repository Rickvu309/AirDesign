import type { Fixture } from "../fixture.js"
import { multiRegionFailoverPoster } from "../multi-region-failover-poster-sample.js"

export const multiRegionFailover = {
  fixtureVariants: { poster: multiRegionFailoverPoster },
} satisfies Fixture

import type { Fixture } from "../fixture.js"
import { hubAndSpokeNetworkPoster } from "../hub-and-spoke-network-poster-sample.js"

export const hubAndSpokeNetwork = {
  fixtureVariants: { poster: hubAndSpokeNetworkPoster },
} satisfies Fixture

import type { Fixture } from "../../../../testing/fixture.js"
import { hubAndSpokeNetworkPoster } from "./poster-sample.js"

export const hubAndSpokeNetwork = {
  fixtureVariants: { poster: hubAndSpokeNetworkPoster },
} satisfies Fixture

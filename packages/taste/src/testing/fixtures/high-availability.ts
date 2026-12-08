import type { Fixture } from "../fixture.js"
import { highAvailabilityPoster } from "../high-availability-poster-sample.js"

export const highAvailability = {
  fixtureVariants: { poster: highAvailabilityPoster },
} satisfies Fixture

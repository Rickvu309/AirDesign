import type { Fixture } from "../../../../testing/fixture.js"
import { highAvailabilityPoster } from "./poster-sample.js"

export const highAvailability = {
  fixtureVariants: { poster: highAvailabilityPoster },
} satisfies Fixture

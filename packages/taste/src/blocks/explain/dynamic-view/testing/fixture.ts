import type { Fixture } from "../../../../testing/fixture.js"
import { dynamicViewPoster } from "./poster-sample.js"

export const dynamicView = {
  fixtureVariants: { poster: dynamicViewPoster },
} satisfies Fixture

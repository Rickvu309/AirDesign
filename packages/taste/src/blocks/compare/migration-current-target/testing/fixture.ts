import type { Fixture } from "../../../../testing/fixture.js"
import { migrationCurrentTargetPoster } from "./poster-sample.js"

export const migrationCurrentTarget = {
  fixtureVariants: { poster: migrationCurrentTargetPoster },
} satisfies Fixture

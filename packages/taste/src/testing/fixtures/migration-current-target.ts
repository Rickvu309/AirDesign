import type { Fixture } from "../fixture.js"
import { migrationCurrentTargetPoster } from "../migration-current-target-poster-sample.js"

export const migrationCurrentTarget = {
  fixtureVariants: { poster: migrationCurrentTargetPoster },
} satisfies Fixture

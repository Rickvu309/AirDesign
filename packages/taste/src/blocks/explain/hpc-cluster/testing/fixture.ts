import type { Fixture } from "../../../../testing/fixture.js"
import { hpcClusterPoster } from "./poster-sample.js"

export const hpcCluster = {
  fixtureVariants: { poster: hpcClusterPoster },
} satisfies Fixture

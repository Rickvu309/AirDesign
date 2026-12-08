import type { Fixture } from "../fixture.js"
import { hpcClusterPoster } from "../hpc-cluster-poster-sample.js"

export const hpcCluster = {
  fixtureVariants: { poster: hpcClusterPoster },
} satisfies Fixture

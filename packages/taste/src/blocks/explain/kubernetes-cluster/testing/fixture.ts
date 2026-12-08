import type { Fixture } from "../../../../testing/fixture.js"
import { kubernetesClusterPoster } from "./poster-sample.js"

export const kubernetesCluster = {
  fixtureVariants: { poster: kubernetesClusterPoster },
  handEdit: {
    links: [
      { from: "payments Pods", to: "ledger Pods", over: "SQL" },
      { from: "ledger Pods", to: "payments Pods", over: "gRPC" },
    ],
  },
} satisfies Fixture

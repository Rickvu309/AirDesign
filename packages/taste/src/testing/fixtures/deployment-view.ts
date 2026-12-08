import type { Fixture } from "../fixture.js"
import { deploymentViewPoster } from "../deployment-view-poster-sample.js"

export const deploymentView = {
  fixtureVariants: { poster: deploymentViewPoster },
  handEdit: {
    links: [
      { from: "Web application (Java)", to: "API application (Java)", over: "HTTPS" },
      { from: "API application (Java)", to: "PostgreSQL database", over: "SQL" },
    ],
  },
} satisfies Fixture

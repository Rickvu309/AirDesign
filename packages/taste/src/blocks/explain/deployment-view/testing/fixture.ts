import type { Fixture } from "../../../../testing/fixture.js"
import { deploymentViewPoster } from "./poster-sample.js"

export const deploymentView = {
  fixtureVariants: { poster: deploymentViewPoster },
  handEdit: {
    links: [
      { from: "Web application (Java)", to: "API application (Java)", over: "HTTPS" },
      { from: "API application (Java)", to: "PostgreSQL database", over: "SQL" },
    ],
  },
} satisfies Fixture

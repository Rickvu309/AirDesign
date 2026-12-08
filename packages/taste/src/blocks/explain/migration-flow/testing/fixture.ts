import type { Fixture } from "../../../../testing/fixture.js"
import { migrationFlowPoster } from "./poster-sample.js"

export const migrationFlow = {
  fixtureVariants: { poster: migrationFlowPoster },
  handEdit: {
    links: [
      { from: "orders", to: "AWS DMS", says: "Streams changes", over: "redo log" },
      { from: "AWS DMS", to: "orders replica", says: "Writes rows", over: "JDBC" },
      { from: "orders replica", to: "orders primary", says: "Cutover: switch writes", over: "Route 53" },
    ],
  },
} satisfies Fixture

import type { Fixture } from "../fixture.js"
import { multiAgentSystemPoster } from "../multi-agent-system-poster-sample.js"

export const multiAgentSystem = {
  fixtureVariants: { poster: multiAgentSystemPoster },
  handEdit: {
    links: [
      { from: "Planning lead", to: "Demand analyst", says: "Model demand", over: "HTTPS" },
      { from: "Demand analyst", to: "Planning lead", says: "Demand model", over: "HTTPS" },
      { from: "Planning lead", to: "Stock planner", says: "Count stock", over: "HTTPS" },
      { from: "Stock planner", to: "Planning lead", says: "Stock count", over: "HTTPS" },
      { from: "Demand analyst", to: "Task ledger", says: "Saves model", over: "Firestore" },
      { from: "Stock planner", to: "Task ledger", says: "Saves count", over: "Firestore" },
    ],
  },
} satisfies Fixture

import type { Fixture } from "../../../../testing/fixture.js"

export const agentArchitecture = {
  handEdit: {
    links: [
      { from: "Support chat", to: "Content filter", says: "Web prompt", over: "HTTPS" },
      { from: "Content filter", to: "Support agent", says: "Safe prompt", over: "HTTPS" },
      { from: "Session memory", to: "Support agent", says: "Past orders", over: "Query" },
      { from: "Support agent", to: "Reasoning model", says: "Plan request", over: "Claude" },
      { from: "Support agent", to: "Order lookup", says: "Lookup call", over: "Invoke" },
      { from: "Order lookup", to: "Support agent", says: "Order state", over: "Invoke" },
      { from: "Support agent", to: "Session memory", says: "New notes", over: "Put" },
    ],
  },
} satisfies Fixture

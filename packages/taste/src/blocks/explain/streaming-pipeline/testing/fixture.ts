import type { Fixture } from "../../../../testing/fixture.js"

export const streamingPipeline = {
  handEdit: {
    links: [
      { from: "Click tracker", to: "clickstream", says: "Page clicks", over: "Kafka" },
      { from: "clickstream-0", to: "sessionizer-1", says: "Owned clicks", over: "TCP" },
      { from: "clickstream-1", to: "sessionizer-2", says: "Lane clicks", over: "SASL" },
    ],
  },
} satisfies Fixture

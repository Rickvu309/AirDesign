import type { Fixture } from "../../../../testing/fixture.js"

export const architecture = {
  fixtureVariants: {
    zoned: {
      elements: [
        {
          name: "Front end",
          layer: "Public subnet",
          type: "Web app",
          technology: "React",
          does: "Shows orders by ID",
          icon: "globe",
        },
        {
          name: "Orders API",
          layer: "Private subnet",
          type: "API",
          technology: "Go",
          does: "Returns order IDs",
          icon: "aws/ecs",
        },
      ],
      zones: [
        { name: "Order network", icon: "aws/vpc-group" },
        { name: "Public subnet", icon: "aws/public-subnet", within: "Order network" },
        { name: "Private subnet", icon: "aws/private-subnet", within: "Order network" },
      ],
      links: [{ from: "Front end", to: "Orders API", says: "Gets ID", over: "TLS" }],
      path: ["Front end", "Orders API"],
    },
  },
  parts: ["node", "boundary", "connector", "arrow", "label", "icon-badge"],
  deviations: {
    connector: "The arrow on each labelled link gives the direction of the exchange and already joins the endpoints.",
    "icon-badge": "The boxes name their type, technology and role. The key explains the diagram marks.",
  },
} satisfies Fixture

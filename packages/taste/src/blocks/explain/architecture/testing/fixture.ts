import type { Fixture } from "../../../../testing/fixture.js"

export const architecture = {
  fixtureVariants: {
    zoned: {
      elements: [
        {
          name: "Web shop",
          layer: "Internet",
          type: "Web app",
          technology: "React",
          does: "Shows order status",
          icon: "globe",
        },
        {
          name: "Gateway",
          layer: "Public subnet",
          type: "Load balancer",
          technology: "ALB",
          does: "Routes requests",
          icon: "aws/elb",
        },
        {
          name: "Orders API",
          layer: "Private subnet",
          type: "API",
          technology: "Go",
          does: "Finds orders by ID",
          icon: "aws/ecs",
        },
      ],
      zones: [
        { name: "Order network", icon: "aws/vpc-group" },
        { name: "Public subnet", icon: "aws/public-subnet", within: "Order network" },
        { name: "Private subnet", icon: "aws/private-subnet", within: "Order network" },
      ],
      links: [
        { from: "Web shop", to: "Gateway", says: "Gets status", over: "HTTPS" },
        { from: "Gateway", to: "Orders API", says: "Forwards ID", over: "HTTPS" },
      ],
      path: ["Web shop", "Gateway", "Orders API"],
    },
  },
  parts: ["node", "boundary", "connector", "arrow", "label", "icon-badge"],
  deviations: {
    connector: "The arrow on each labelled link gives the direction of the exchange and already joins the endpoints.",
    "icon-badge": "The boxes name their type, technology and role. The key explains the diagram marks.",
  },
} satisfies Fixture

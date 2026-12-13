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
    arrow:
      "The hub drawing routes each link as its own line through the channel beside the hub, so it can converge on the hub's ports.",
    boundary: "Each layer is a tabbed field the hub drawing places itself; classic notation still draws boundaries.",
    label:
      "Each card's name, role and technology are text layers of the service card; classic notation still draws labels.",
    node: "Each part is a service card with a square tile; classic notation still draws nodes.",
  },
} satisfies Fixture

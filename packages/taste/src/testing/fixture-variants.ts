import { dataPipelinePoster } from "./data-pipeline-poster-sample.js"
import { eventDrivenPoster } from "./event-driven-poster-sample.js"
import { observabilityPoster } from "./observability-poster-sample.js"

export type Sample = Readonly<Record<string, unknown>>

export const fixtureVariants: Readonly<Record<string, Readonly<Record<string, Sample>>>> = {
  architecture: {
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
  "data-pipeline": { poster: dataPipelinePoster },
  "event-driven": { poster: eventDrivenPoster },
  "observability-pipeline": { poster: observabilityPoster },
  radar: {
    legend: {
      title: "North and South scored within four points on every measure",
      profiles: [
        ["North", [80, 85, 78, 94, 88, 82]],
        ["South", [76, 81, 74, 90, 84, 78]],
      ],
    },
  },
}

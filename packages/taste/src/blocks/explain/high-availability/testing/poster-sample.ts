import type { Sample } from "../../../../testing/fixture.js"

const part = (name: string, layer: string, zone: string, type: string, does: string, icon: string) => ({
  name,
  layer,
  ...(zone === "" ? {} : { zone }),
  type,
  technology: "",
  does,
  icon,
})

const zones = ["eu-west-1a", "eu-west-1b", "eu-west-1c"]
const tier = (label: string, layer: string, type: string, does: string, icon: string) =>
  zones.map((zone) => part(`${label} ${zone.slice(-2)}`, layer, zone, type, does, icon))

export const highAvailabilityPoster: Sample = {
  size: "poster",
  title: "Health checks keep checkout serving when eu-west-1a fails",
  region: "AWS Region eu-west-1 (Ireland)",
  zones,
  lost: "eu-west-1a",
  elements: [
    part("Checkout balancer", "Load balancing", "", "Balancer", "Checks health", "aws/elb"),
    ...tier("Web", "Web group", "Web server", "Serves pages", "aws/ec2"),
    ...tier("API", "API group", "Container", "Prices orders", "aws/ecs"),
    ...tier("Orders", "Orders database", "Database", "Stores orders", "aws/aurora").map((part) => ({
      ...part,
      does: { "Orders 1a": "Primary, lost", "Orders 1b": "Promoted primary, takes writes", "Orders 1c": "Replica" }[
        part.name
      ]!,
    })),
  ],
  links: [
    ...zones.map((zone) => ({
      from: "Checkout balancer",
      to: `Web ${zone.slice(-2)}`,
      says: "If alive",
      over: "HTTP",
    })),
    ...zones.map((zone) => ({ from: `Web ${zone.slice(-2)}`, to: `API ${zone.slice(-2)}`, over: "HTTP" })),
    ...zones.map((zone) => ({ from: `API ${zone.slice(-2)}`, to: `Orders ${zone.slice(-2)}`, over: "SQL" })),
  ].map((link) =>
    link.from === "Checkout balancer" && link.to === "Web 1b"
      ? { ...link, says: "Routes to the healthy zone" }
      : link.from === "Web 1b"
        ? { ...link, says: "Sends the order on" }
        : link.from === "API 1b"
          ? { ...link, says: "Writes the order" }
          : link,
  ),
  path: ["Checkout balancer", "Web 1b", "API 1b", "Orders 1b"],
}

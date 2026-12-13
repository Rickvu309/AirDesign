import { describe, expect, it } from "vitest"

import { block, blockGuide } from "./catalog/index.js"
import { formats, style } from "./index.js"

type Props = Record<string, unknown>
type Entry = Record<string, unknown>

const theme = style("neutral")!.theme
const { size } = formats[0]!

function said(name: string, props: Props): string | undefined {
  try {
    block(name, props, { theme, size })
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

const reordered = (props: Props, note: string) => {
  const order = /in this order, keeping every link: (.*?)(?:\.|$)/mu.exec(note)![1]!.split(", ")
  const elements = [...(props.elements as Entry[])].sort(
    (a, b) => order.indexOf(String(a.name)) - order.indexOf(String(b.name)),
  )
  return { ...props, elements }
}

const componentView: Props = {
  finding: "Every invoice request is taxed before it is saved",
  zones: [
    {
      name: "Billing service",
      icon: "tech/spring",
      technology: "Spring Boot",
      does: "Handles invoice requests",
    },
  ],
  elements: [
    {
      name: "Invoice intake",
      layer: "Billing service",
      type: "Component",
      technology: "Spring Web",
      does: "Accepts requests",
      provides: "Invoices",
    },
    {
      name: "Tax check",
      layer: "Billing service",
      type: "Component",
      technology: "Spring bean",
      does: "Checks tax",
    },
    {
      name: "Invoice totals",
      layer: "Billing service",
      type: "Component",
      technology: "Spring bean",
      does: "Adds totals",
    },
    {
      name: "Invoice store",
      layer: "Billing service",
      type: "Component",
      technology: "Spring Data",
      does: "Saves invoices",
      requires: "Storage",
    },
    {
      name: "Accounts app",
      layer: "",
      type: "Container",
      technology: "React",
      does: "Sends requests",
      icon: "tech/react",
    },
    {
      name: "Invoice database",
      layer: "",
      type: "Container",
      technology: "PostgreSQL",
      does: "Holds invoices",
      icon: "tech/postgresql",
    },
  ],
  links: [
    {
      from: "Accounts app",
      to: "Invoice intake",
      says: "Sends requests",
      over: "HTTPS",
      protocolMeaning: "secure web",
    },
    {
      from: "Invoice intake",
      to: "Tax check",
      says: "Checks tax",
      over: "Method call",
    },
    {
      from: "Tax check",
      to: "Invoice totals",
      says: "Adds totals",
      over: "Method call",
    },
    {
      from: "Invoice totals",
      to: "Invoice store",
      says: "Saves invoice",
      over: "Method call",
    },
    {
      from: "Invoice store",
      to: "Invoice database",
      says: "Saves invoice",
      over: "SQL",
      protocolMeaning: "database queries",
    },
  ],
}
const containerView: Props = {
  size: "slide",
  finding: "The booking app saves reservations and sends confirmations",
  zones: [
    {
      name: "Studio Bookings",
      icon: "",
    },
  ],
  elements: [
    {
      name: "Musician",
      layer: "",
      type: "Person",
      technology: "",
      does: "Reserves rehearsal studios",
    },
    {
      name: "Booking app",
      layer: "Studio Bookings",
      type: "Web app",
      technology: "Cloud Run",
      does: "Takes reservations",
    },
    {
      name: "Reservation store",
      layer: "Studio Bookings",
      type: "Database",
      technology: "PostgreSQL",
      does: "Holds reservations",
    },
    {
      name: "Mail relay",
      layer: "",
      type: "Software System",
      technology: "",
      does: "Delivers confirmations",
    },
  ],
  links: [
    {
      from: "Musician",
      to: "Booking app",
      says: "Reserves studios",
      over: "HTTPS",
      protocolMeaning: "secure web",
    },
    {
      from: "Booking app",
      to: "Reservation store",
      says: "Saves bookings",
      over: "SQL",
      protocolMeaning: "database queries",
    },
    {
      from: "Booking app",
      to: "Mail relay",
      says: "Confirms booking",
      over: "SMTP",
      protocolMeaning: "email",
    },
  ],
}
const sends: Props = {
  ...containerView,
  links: (containerView.links as Entry[]).map((each) =>
    each.says === "Saves bookings" ? { ...each, says: "Sends data" } : each,
  ),
}
const hpcCluster: Props = {
  title:
    "Only the 16 gpu nodes carry graphics cards, while the cpu and highmem partitions run every other job that the scheduler places across the shared cluster, so a team that needs graphics cards waits for a gpu node",
  access: [
    {
      name: "Login node",
      type: "Access",
      technology: "",
      does: "Users submit jobs",
      icon: "aws/ec2",
    },
    {
      name: "Slurm controller",
      type: "Scheduler",
      technology: "Slurm",
      does: "Allocates nodes",
      icon: "aws/server-contents",
    },
  ],
  partitions: [
    {
      name: "cpu",
      nodes: "64",
      technology: "hpc7a",
      does: "Compute nodes",
      icon: "aws/ec2",
    },
    {
      name: "gpu",
      nodes: "16",
      technology: "p5",
      does: "Graphics card nodes",
      icon: "aws/ec2",
    },
    {
      name: "highmem",
      nodes: "8",
      technology: "x2iedn",
      does: "High-memory nodes",
      icon: "aws/ec2",
    },
  ],
  fabric: "Elastic Fabric Adapter (EFA), 3,200 Gb/s",
  storage: [
    {
      name: "/scratch",
      type: "File system",
      technology: "FSx for Lustre",
      does: "Shared by all partitions",
      icon: "aws/fsx",
    },
  ],
}
const multiAgent: Props = {
  title: "Planning lead splits restocking between two agents",
  runtime: "Google Cloud, Vertex AI Agent Engine",
  elements: [
    {
      name: "Planning lead",
      layer: "Orchestration",
      type: "Orchestrator",
      technology: "",
      does: "Splits restocking work",
      icon: "gcp/vertex-ai",
    },
    {
      name: "Demand analyst",
      layer: "Demand",
      type: "Specialist agent",
      technology: "",
      does: "Forecasts sales",
      icon: "gcp/vertex-ai",
    },
    {
      name: "Stock planner",
      layer: "Stock",
      type: "Specialist agent",
      technology: "",
      does: "Checks stock",
      icon: "gcp/vertex-ai",
    },
    {
      name: "Task ledger",
      layer: "Shared state",
      type: "Shared memory",
      technology: "",
      does: "Holds task results",
      icon: "gcp/firestore",
    },
  ],
  links: [
    {
      from: "Planning lead",
      to: "Demand analyst",
      says: "Forecast sales",
      over: "A2A",
    },
    {
      from: "Demand analyst",
      to: "Planning lead",
      says: "Return forecast",
      over: "A2A",
    },
    {
      from: "Planning lead",
      to: "Stock planner",
      says: "Check stock",
      over: "A2A",
    },
    {
      from: "Stock planner",
      to: "Planning lead",
      says: "Return stock",
      over: "A2A",
    },
    {
      from: "Demand analyst",
      to: "Task ledger",
      says: "Write forecast",
      over: "write",
    },
    {
      from: "Stock planner",
      to: "Task ledger",
      says: "Write stock",
      over: "write",
    },
  ],
}
const requestPath: Props = {
  title: "Checkout meets its 300 ms budget with a 30 ms transit reserve",
  elements: [
    {
      name: "CloudFront",
      layer: "Edge",
      type: "CDN",
      technology: "AWS",
      does: "Terminates HTTPS",
      icon: "aws/cloudfront",
    },
    {
      name: "Load balancer",
      layer: "Balancer",
      type: "Load balancer",
      technology: "AWS",
      does: "Routes requests",
      icon: "aws/elastic-load-balancing",
    },
    {
      name: "Fargate API",
      layer: "API",
      type: "Service",
      technology: "Fargate",
      does: "Runs checkout",
      icon: "aws/fargate",
    },
    {
      name: "Orders store",
      layer: "Data",
      type: "Database",
      technology: "Aurora",
      does: "Stores orders",
      icon: "aws/aurora",
    },
  ],
  links: [
    {
      from: "CloudFront",
      to: "Load balancer",
      says: "Forwards request",
      over: "HTTPS",
    },
    {
      from: "Load balancer",
      to: "Fargate API",
      says: "Routes request",
      over: "HTTPS",
    },
    {
      from: "Fargate API",
      to: "Orders store",
      says: "Reads orders",
      over: "SQL",
    },
  ],
  zones: [],
  hops: [
    {
      name: "CloudFront",
      ms: 20,
    },
    {
      name: "Load balancer",
      ms: 20,
    },
    {
      name: "Fargate API",
      ms: 80,
    },
    {
      name: "Orders store",
      ms: 150,
    },
  ],
  budget: {
    name: "Checkout budget (99th percentile)",
    ms: 300,
    allowance: {
      name: "Network transit",
      ms: 30,
    },
  },
}

describe("architecture refusals name the exact change", () => {
  it("orders C4 cards so a link that skips a card routes", () => {
    const note = said("component-view", componentView)!
    expect(note).toContain(
      'there is no clear gutter for "Tax check to Invoice totals": Accounts app to Invoice intake skips Tax check',
    )
    expect(note).toContain(
      "List elements in this order, keeping every link: Tax check, Invoice intake, Invoice totals, Invoice store",
    )
    expect(said("component-view", reordered(componentView, note))).toBeUndefined()
  })

  it("adds the cut a reordered C4 view still needs to fit the slide", () => {
    const crowded = {
      ...sends,
      elements: (sends.elements as Entry[]).map((each) =>
        each.name === "Booking app" ? { ...each, does: "Takes reservations from bands" } : each,
      ),
    }
    const note = said("container-view", crowded)!
    expect(note).toContain("Booking app to Mail relay skips Reservation store")
    expect(note).toContain(
      "keeping every link: Musician, Reservation store, Booking app, Mail relay. That order is a little too tall: cut ",
    )
    const next = said("container-view", reordered(crowded, note))!
    expect(next).toMatch(
      /needs \d+ px of height and a slide's body holds 680 px\. Over by \d+ px\. Cheapest cut that fits: /u,
    )
  })

  it("gives the overflow in px and the cut that fits a tall block", () => {
    const note = said("hpc-cluster", hpcCluster)!
    expect(note).toMatch(
      /need \d+ px of height and it holds 680 px\. Over by \d+ px\. Cheapest cut that fits: set title to ""/u,
    )
    expect(said("hpc-cluster", { ...hpcCluster, title: "" })).toBeUndefined()
    const many = said("multi-agent-system", multiAgent)!
    expect(many).toMatch(
      /Over by \d+ px\. Cheapest cut that fits: leave does empty on Planning lead, and leave icon empty on elements, and leave runtime empty\./u,
    )
    const icons = (multiAgent.elements as Entry[]).map((each, at) => ({
      ...each,
      icon: "",
      ...(at === 0 ? { does: "" } : {}),
    }))
    expect(said("multi-agent-system", { ...multiAgent, elements: icons, runtime: "" })).toBeUndefined()
  })

  it("names a part that shares its layer's name and says how to rename it", () => {
    const clash = {
      ...requestPath,
      elements: (requestPath.elements as Entry[]).map((each, at) =>
        at === 0 ? { ...each, name: "Edge", layer: "Edge" } : each,
      ),
      links: (requestPath.links as Entry[]).map((each, at) =>
        at === 0 ? { ...each, from: "Edge", says: "Reads orders" } : each,
      ),
      hops: (requestPath.hops as Entry[]).map((each, at) => (at === 0 ? { ...each, name: "Edge" } : each)),
    }
    expect(said("request-path", clash)).toContain(
      '"Edge" names the part "Edge", which sits in layer "Edge", and the layer "Edge". Rename the part in elements and in every link, hop and path that names it, for example to "Edge CDN", or rename the layer',
    )
  })

  it("names the characters a request-path lane holds", () => {
    const note = said("request-path", requestPath)!
    expect(note).toMatch(
      /^request-path: shorten "Forwards request" on CloudFront to Load balancer to \d+ characters or fewer in total, spaces included, such as "Sends data", so its label fits the lane between cards/u,
    )
    const short = {
      ...requestPath,
      links: (requestPath.links as Entry[]).map((each) => ({ ...each, says: "Reads orders" })),
    }
    expect(said("request-path", short)).toBeUndefined()
  })

  it("states the same rules before a send", () => {
    expect(blockGuide("component-view")!.markdown).toContain("List parts in the order the main flow runs")
    expect(blockGuide("container-view")!.markdown).toContain("is refused with the order to use")
    expect(blockGuide("request-path")!.markdown).toContain(
      'Name every layer differently from every part: a part "Edge" in a layer "Edge" is refused.',
    )
    expect(blockGuide("hpc-cluster")!.markdown).toContain("refused with the cheapest cut that fits")
  })
})

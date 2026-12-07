import * as doom from "@airdesign/doom"

import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const insert = (block: string, slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "${block}", parent: "${slide}", ...${JSON.stringify(props)} })`

const named = (end: doom.Doom, name: string) => looksOf(end).some(({ node }) => doom.propOf(node, "name") === name)

const subnets = [
  { name: "web-1a", zone: "us-east-1a", tier: "Public", cidr: "10.20.0.0/24", routeTable: "Public" },
  { name: "web-1b", zone: "us-east-1b", tier: "Public", cidr: "10.20.1.0/24", routeTable: "Public" },
  { name: "app-1a", zone: "us-east-1a", tier: "Private", cidr: "10.20.16.0/20", routeTable: "Private" },
  { name: "app-1b", zone: "us-east-1b", tier: "Private", cidr: "10.20.32.0/20", routeTable: "Private" },
]
const subnetProps = {
  title: "Only the web tier reaches the internet gateway directly",
  subtitle: "Private subnets send outbound traffic through one network address translation (NAT) gateway",
  vpc: "shop-vpc",
  range: "10.20.0.0/16",
  zones: ["us-east-1a", "us-east-1b"],
  tiers: ["Public", "Private"],
}

const subnetPlan: Scenario = {
  id: "subnet-plan-shop-vpc",
  prompt:
    "Lay out our shop-vpc (10.20.0.0/16) subnets across us-east-1a and us-east-1b. Public tier: web-1a 10.20.0.0/24 and web-1b 10.20.1.0/24, on the Public route table with 0.0.0.0/0 to the internet gateway. Private tier: app-1a 10.20.16.0/20 and app-1b 10.20.32.0/20, on the Private route table with 0.0.0.0/0 to a NAT gateway in 1a.",
  theme: "technical",
  script: (slide) =>
    insert("subnet-plan", slide, {
      ...subnetProps,
      subnets,
      routeTables: [
        { name: "Public", routes: ["0.0.0.0/0 to internet gateway"] },
        { name: "Private", routes: ["0.0.0.0/0 to NAT gateway in 1a"] },
      ],
    }),
  landed: (end) =>
    subnets.every(({ name }) => named(end, `Subnet: ${name}`)) &&
    named(end, "Route table: Public") &&
    named(end, "Route table: Private"),
  wrong: (slide) =>
    insert("subnet-plan", slide, {
      ...subnetProps,
      subnets: subnets.map(({ name, zone, tier }) => ({ name, zone, tier })),
    }),
  reason: "tool",
}

const layers = [
  { name: "Content and data", owners: ["customer", "customer", "customer"] },
  { name: "Access policies", owners: ["customer", "customer", "customer"] },
  { name: "Application code", owners: ["customer", "customer", "provider"] },
  { name: "Network security", owners: ["customer", "shared", "provider"] },
  { name: "Operating system", owners: ["customer", "provider", "provider"] },
  { name: "Hardware and facilities", owners: ["provider", "provider", "provider"] },
]

const sharedResponsibility: Scenario = {
  id: "shared-responsibility-google-cloud",
  prompt:
    "Show who secures what on Google Cloud for infrastructure (IaaS), platform (PaaS) and software as a service (SaaS). The customer always owns content and data and access policies. Application code is the customer's in IaaS and PaaS, Google's in SaaS. Network security is the customer's in IaaS, shared in PaaS and Google's in SaaS. The operating system is the customer's only in IaaS. Google owns hardware and facilities everywhere.",
  theme: "consulting",
  script: (slide) =>
    insert("shared-responsibility", slide, {
      title: "Customers keep content and access policies in every model",
      subtitle: "Google Cloud: infrastructure (IaaS), platform (PaaS) and software as a service (SaaS)",
      provider: "Google",
      models: ["IaaS", "PaaS", "SaaS"],
      layers,
    }),
  landed: (end) =>
    layers.every(({ name }) => named(end, `Layer: ${name}`)) &&
    named(end, "Owner: Network security in PaaS") &&
    named(end, "Boundary step: 1"),
  wrong: (slide) =>
    insert("shared-responsibility", slide, {
      provider: "Google",
      models: ["IaaS", "PaaS", "SaaS"],
      layers: layers.map(({ name }) => name),
    }),
  reason: "tool",
}

const devices = [
  { name: "Leviton 24-port fibre patch panel", role: "Patch panel", start: 24, units: 1, kind: "device" },
  { name: "Juniper EX4400", role: "Access switch 02", start: 23, units: 1, kind: "device" },
  { name: "Juniper EX4400", role: "Access switch 01", start: 22, units: 1, kind: "device" },
  { name: "Filler panel", role: "", start: 21, units: 1, kind: "filler" },
  { name: "Dell PowerEdge R660", role: "Server 01", start: 18, units: 1, kind: "device" },
  { name: "Reserved for a second UPS", role: "", start: 3, units: 8, kind: "reserved" },
  { name: "Eaton 5PX G2", role: "UPS 01", start: 1, units: 2, kind: "device" },
]

const rack: Scenario = {
  id: "rack-branch-comms",
  prompt:
    "Draw the front of our 24U branch comms rack: a Leviton 24-port fibre patch panel at U24, two Juniper EX4400 access switches at U23 and U22, a filler panel at U21, a Dell PowerEdge R660 server at U18, and a 2U Eaton 5PX G2 UPS at U1-U2. Keep U3-U10 reserved for a second UPS.",
  theme: "editorial",
  script: (slide) =>
    insert("rack", slide, {
      title: "Eight units stay reserved for a second power supply",
      subtitle: "Branch comms rack, front face, in rack units (U); uninterruptible power supply (UPS) at the bottom",
      face: "Front",
      height: 24,
      devices,
    }),
  landed: (end) =>
    ["Device: Patch panel", "Device: Access switch 02", "Device: UPS 01", "Callout: Server 01"].every((name) =>
      named(end, name),
    ),
  wrong: (slide) =>
    insert("rack", slide, {
      face: "Front",
      height: 24,
      devices: devices.map(({ name, role, kind }) => ({ name, role, kind })),
    }),
  reason: "tool",
}

const forums = [
  { cadence: "Quarterly", forum: "Board review", chair: "Board chair", decides: "Strategy and capital plan" },
  { cadence: "Monthly", forum: "Executive committee", chair: "CEO", decides: "Budget shifts above €2m" },
  { cadence: "Monthly", forum: "Investment committee", chair: "CFO", decides: "Projects above €500k" },
  { cadence: "Weekly", forum: "Operations review", chair: "COO", decides: "Staffing and supply fixes" },
]

const operatingRhythm: Scenario = {
  id: "operating-rhythm-governance",
  prompt:
    "Show our governance rhythm: the board review meets quarterly, chaired by the board chair, and decides strategy and the capital plan. Monthly, the CEO chairs the executive committee (budget shifts above €2m) and the CFO chairs the investment committee (projects above €500k). Weekly, the COO chairs the operations review on staffing and supply fixes.",
  theme: "consulting",
  script: (slide) =>
    insert("operating-rhythm", slide, {
      title: "Four forums own every decision, from strategy down to staffing",
      subtitle: "Governance forums by how often they meet, with each forum's chair",
      forums,
    }),
  landed: (end) =>
    ["Cadence: Quarterly", "Cadence: Weekly", "Forum: Investment committee", "Decides: Operations review"].every(
      (name) => named(end, name),
    ),
  wrong: (slide) =>
    insert("operating-rhythm", slide, { forums: forums.map((forum) => ({ ...forum, cadence: "Monthly" })) }),
  reason: "tool",
}

export const gridRows = [subnetPlan, sharedResponsibility, rack, operatingRhythm].map(diagramRow)

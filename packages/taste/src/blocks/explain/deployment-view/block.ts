import { pastMost, BlockPropertyError, choice, counts, items, text, names } from "../../../tree/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { deploymentParts, type Host, type Instance } from "./deployment-hosts.js"
import { bodyFrame } from "../../../families/services/index.js"
import { zonePosterPage } from "../../../families/zones/index.js"
import { zoneFills, zoneLayout } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const slide = counts({ instances: 8, hosts: 6, columns: 4, across: 2, links: 8 })
const poster = counts({ instances: 9, hosts: 12, columns: 9, across: 3, links: 12 })
const sizes = ["auto", "slide", "poster"] as const

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `deployment-view: ${note}`)
}

const split = (field: string, note: string): never =>
  refuse(field, `${note}. To fit it, split it into two diagrams, one per host group`)

const host = (name: string, icon: string, count: string, within = ""): Host => ({
  name,
  icon,
  count,
  ...(within === "" ? {} : { within }),
})

const hosts: readonly Host[] = [
  host("AWS region eu-west-1", "aws/region", ""),
  host("Virtual private cloud (VPC)", "aws/vpc-group", "", "AWS region eu-west-1"),
  host("Linux servers", "aws/ec2", "2", "Virtual private cloud (VPC)"),
  host("AWS Fargate", "aws/fargate", "3", "Virtual private cloud (VPC)"),
  host("Amazon Aurora", "aws/aurora", "2", "Virtual private cloud (VPC)"),
]

const instance = (name: string, at: string, technology: string, icon: string, does: string): Instance => ({
  name,
  host: at,
  type: "Container",
  technology,
  each: "1",
  icon,
  does,
})

const instances: readonly Instance[] = [
  instance("Web application (Java)", "Linux servers", "Java", "tech/java", "Serves pages"),
  instance("API application (Java)", "AWS Fargate", "Java", "tech/java", "Runs the API"),
  instance("PostgreSQL database", "Amazon Aurora", "PostgreSQL", "tech/postgresql", "Stores accounts"),
]

const links: readonly ZoneLink[] = [
  { from: "Web application (Java)", to: "API application (Java)", over: "HTTPS" },
  { from: "API application (Java)", to: "PostgreSQL database", over: "SQL" },
]

type Input = {
  readonly size: (typeof sizes)[number]
  readonly hosts: readonly Host[]
  readonly instances: readonly Instance[]
  readonly links: readonly ZoneLink[]
}

function fits({ hosts, instances, links }: Input, limits: typeof slide | typeof poster) {
  const columns = new Set(instances.map(({ host }) => host.trim()))
  return (
    instances.length <= limits.instances &&
    hosts.length <= limits.hosts + 1 &&
    links.length <= limits.links &&
    columns.size <= limits.columns
  )
}

function formOf(input: Input) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fits(input, slide) ? "poster" : undefined
}

const sampleRoute = ["API application (Java)", "PostgreSQL database"]

export const deploymentView = defineBlock({
  name: "deployment-view",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show where containers run in one environment: nested hosts with instance counts.",
  guidance: [
    "Use `kubernetes-cluster` for control planes, Pods and Service selection, and `architecture` for cloud-service cards in layers.",
    `Name the system in \`system\` and the one environment in \`environment\`. List the deployment nodes in \`hosts\`, outermost first, each inside its parent through \`within\`, such as a region, then a network, then servers. Name each node by its type, such as AWS region eu-west-1 or Linux servers, and give every node that runs instances its count of hosts in \`count\`; leave count empty on grouping nodes. Name each instance after the container it runs, with type Container and its technology, what it does in \`does\`, its node in \`host\` and how many run on each host in \`each\`. Keep node names short: the count is added as ×2. Link instances on neighbouring nodes with what the link does in \`says\` and the protocol in \`over\`. A slide takes up to ${String(slide.columns)} nodes that run instances and ${String(slide.instances)} instances. Size auto moves a larger deployment to the poster: up to ${String(poster.instances)} instances and ${String(poster.hosts)} nodes. Name the parts of the route to light in \`path\`, in calling order; without it the block lights the longest route from an entry part, and \`path: []\` lights none.`,
  ].join("\n\n"),
  layout: "graph",
  fill: (props, kit) =>
    formOf(props) === "poster" ? [] : zoneFills(kit, props, { grownFrom: { ...props, title: "" } }),
  formOf,
  minimum: { w: "{sizing.deploymentView.minimum.w}", h: "{sizing.deploymentView.minimum.h}" },
  props: {
    path: names(sampleRoute, { min: 0, max: slide.instances, deferMax: true }),
    size: choice(sizes, "auto"),
    title: text(
      "Two Linux servers call three AWS Fargate tasks, which share two Amazon Aurora instances",
      titleMeaning,
    ),
    system: text("Internet banking system"),
    environment: text("Production"),
    hosts: items(["name", "icon", "count"], hosts, { min: 1, max: poster.hosts + 1, deferMax: true }, ["within"]),
    instances: items(
      ["name", "host", "type", "technology", "each"],
      instances,
      {
        min: 1,
        max: poster.instances,
        deferMax: true,
      },
      ["icon", "does"],
    ),
    links: items(["from", "to", "over"], links, { min: 0, max: poster.links, deferMax: true }, ["says"]),
  },
  variants: [],
  advice: "Use shorter host names, fewer instances, or split the deployment by host group.",
  build: (input, kit) => {
    const { title, system, environment, hosts, instances, links } = input
    const onPoster = formOf(input) === "poster"
    const most = onPoster ? poster : slide
    const told = onPoster
      ? { reads: "a poster", fix: "Split the deployment by host group." }
      : { reads: "a slide", fix: "Use size auto or poster for a larger deployment." }
    pastMost("instances", instances.length, most.instances, { things: "instances", ...told })
    pastMost("hosts", hosts.length, most.hosts + 1, { things: "nodes", ...told })
    pastMost("links", links.length, most.links, { things: "links", ...told })
    const drawn = deploymentParts(
      { environment, hosts, instances, links },
      onPoster ? split : refuse,
      onPoster ? "" : "container instance",
    )
    const scope = `deployment in the ${environment.trim()} environment`
    const named = system.trim() === "" ? `D${scope.slice(1)}` : `${system.trim()}: ${scope}`
    if (onPoster)
      return zonePosterPage(
        kit,
        "Deployment view poster",
        [{ text: title, size: "heading" }],
        [],
        split,
        (page) =>
          zoneLayout(
            {
              anatomy: true,
              frame: named,
              parts: drawn.parts,
              zones: drawn.zones,
              links: drawn.links,
              limits: { most: poster.columns, across: poster.across, advised: true },
              growth: 1,
              form: "poster",
              poster: { sheet: true },
              spread: true,
              refuse: split,
            },
            page,
          ).child,
      )
    const { child } = zoneLayout(
      {
        fields: true,
        tile: "row",
        route: { given: input.path, sample: sampleRoute },
        parts: drawn.parts,
        zones: drawn.zones,
        links: drawn.links,
        limits: { most: slide.columns, across: slide.across, advised: true },
        growth: kit.number("{sizing.deploymentView.growth}"),
        neighboursOnly: true,
        routing: "lanes",
        refuse,
      },
      kit,
    )
    return bodyFrame("Deployment view", [
      ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
      kit.part("label", { name: "Environment", text: named, size: "caption" }, { sizing: { w: "fill", h: "hug" } }),
      child,
    ])
  },
})

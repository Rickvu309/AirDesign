import * as doom from "@airdesign/doom"
import { themeProblems } from "@airdesign/doom/testing"
import { iconProblems, lineProblems, problemRules, style } from "@airdesign/taste"

import { isMonoFont } from "../problem-words.js"
import { bpmnProcess } from "./bpmn-scenario.js"
import { classDiagram } from "./class-diagram-scenario.js"
import { dataPipelineScenario } from "./data-pipeline-example.js"
import { gitGraph } from "./git-graph-scenario.js"
import { numberedRouteScenarios } from "./numbered-route-scenarios.js"
import { cachePatternScenario, requestPathScenario } from "./request-cache-scenarios.js"
import { type Attempt, type Reason, run } from "./score.js"
import { stateMachineScenario } from "./state-machine-scenario.js"
import { componentView } from "./suite-component-view.js"
import { containerView } from "./suite-container-view.js"
import { dataFlow } from "./suite-data-flow.js"
import { microservicesMapScenario, systemLandscapeScenario } from "./suite-estate-maps.js"
import { highAvailabilityScenario } from "./suite-high-availability.js"
import { hubAndSpokeNetworkScenario } from "./suite-hub-and-spoke-network.js"
import { trustZonesScenario } from "./suite-trust-zones.js"
import { hybridConnectivityScenario } from "./suite-hybrid-connectivity.js"
import { controlDataPlaneScenario, tenancyModelScenario } from "./suite-planes-tenancy.js"
import { serviceMeshScenario } from "./suite-service-mesh.js"
import { stageScenarios } from "./suite-stage-scenarios.js"
import { migrationCurrentTargetScenario } from "./suite-migration-current-target.js"
import { threatModel } from "./suite-threat-model.js"
import type { SuiteRow } from "./suite.js"
import { multiRegionFailoverScenario } from "./suite-multi-region-failover.js"
import { referenceStackScenario } from "./suite-reference-stack.js"
import { useCase } from "./use-case-scenario.js"

const estimate = doom.measureWith({})

type Look = { readonly node: doom.Node; readonly icon?: string; readonly stroke: string; readonly text: string }

function diagramDeck(theme: string) {
  const grown = doom.doomFromTree({ theme: style(theme)!.theme, slides: [{ name: "Architecture", children: [] }] })
  return { deck: () => grown.doom, slide: grown.slides[0]! as string }
}

const paintOf = (paints: readonly doom.Paint[] | undefined) =>
  (paints ?? []).map((paint) => (paint.kind === "solid" ? JSON.stringify(paint.color) : paint.kind)).join(" ")

export function looksOf(end: doom.Doom): readonly Look[] {
  return [...end.nodes.values()].flatMap((node) => {
    if (!doom.onDeck(end.nodes, node.id) || node.type === "deck" || node.type === "slide") return []
    const geometry = doom.propOf(node, "geometry")
    return [
      {
        node,
        ...(geometry?.kind === "icon" ? { icon: geometry.name } : {}),
        stroke: paintOf(doom.propOf(node, "strokes")),
        text: doom.propOf(node, "text")?.chars ?? "",
      },
    ]
  })
}

const painted = (end: doom.Doom): readonly doom.Write[] =>
  looksOf(end).flatMap(({ node }) =>
    (["fills", "strokes", "text"] as const).flatMap((prop) => {
      const value = doom.propOf(node, prop)
      return value === undefined ? [] : [{ node: node.id, prop, value } as doom.Write]
    }),
  )

export function problemsOf(end: doom.Doom): readonly unknown[] {
  const slides = doom.slidesOf(end).map((slide) => slide.id)
  return [
    ...slides.flatMap((slide) => {
      const layers = doom.resolveSlide(end, slide, estimate)
      return [
        ...doom.slideLayoutProblems(end, slide, layers, estimate, problemRules),
        ...lineProblems(end, layers, "all"),
      ]
    }),
    ...themeProblems(end, painted(end)).filter(
      (problem) => problem.code !== "off-font" || !isMonoFont(end, problem.font),
    ),
    ...iconProblems(end, slides),
  ]
}

const color = (name: string) => JSON.stringify({ var: name })
const icons = (end: doom.Doom) => looksOf(end).filter((look) => look.icon !== undefined)
const labels = (end: doom.Doom) =>
  looksOf(end).flatMap(({ node, text }) =>
    doom.propOf(node, "geometry")?.kind === "line" && text !== "" ? [text] : [],
  )

function dashedDepth(end: doom.Doom, id: doom.NodeId): number {
  let depth = 0
  for (let at = doom.parentOf(end.nodes.get(id))?.id; at !== undefined; at = doom.parentOf(end.nodes.get(at))?.id) {
    const holder = end.nodes.get(at)
    if (holder?.type === "frame" && doom.propOf(holder, "stroke")?.dash === "dash") depth += 1
  }
  return depth
}

function depthOf(end: doom.Doom, id: doom.NodeId, zones: readonly { readonly name: string }[]): number {
  const names = new Set(zones.map(({ name }) => name))
  let depth = 0
  for (let at = doom.parentOf(end.nodes.get(id))?.id; at !== undefined; at = doom.parentOf(end.nodes.get(at))?.id) {
    const holder = end.nodes.get(at)
    if (holder?.type === "frame" && names.has(doom.propOf(holder, "name") ?? "")) depth += 1
  }
  return depth
}

const iconsIn = (end: doom.Doom, pack: string) => icons(end).filter(({ icon }) => icon!.startsWith(`${pack}/`))
const original = (looks: readonly Look[]) => looks.every(({ stroke }) => stroke === "")
const darkMarks = new Set(["tech/kafka", "tech/github", "tech/websocket"])

const blockScript = (slide: string, title: string, props: Readonly<Record<string, unknown>>) => `
const v = variables({})
insert({ parent: "${slide}", kind: "text", textStyle: "title", text: ${JSON.stringify(title)}, box: { x: v["layout.margin.side"], y: v["layout.region.title.y"], w: v["layout.region.body.w"], h: 120 } })
insert({ kind: "block", block: "architecture", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`

const kitScript = (slide: string, title: string, body: string) => `
const v = variables({})
const s = "${slide}"
const nodes = (id) => get({ target: id }).nodes.map((node) => node.id)
const outer = []
const zone = (parent, name, icon, box, look = {}) => {
  const [made] = copy({ from: "kit/cloud-zone", parent, ...(box === undefined ? {} : { box }) })
  if (parent === s) outer.push(made)
  const [, , mark, label, contents] = nodes(made)
  update({ target: mark, icon, ...look })
  update({ target: label, text: name })
  return contents
}
const card = (parent, title, spec, icon, look = {}) => {
  const [made] = copy({ from: "kit/service-card", parent })
  const [, mark, head, line] = nodes(made)
  update({ target: mark, icon, ...(look.icon ?? {}) })
  update({ target: head, text: "**" + title + "**" })
  update({ target: line, text: spec })
  if (look.card !== undefined) update({ target: made, ...look.card })
  return made
}
const link = (from, to, text, stroke) =>
  insert({ parent: s, kind: "line", from: { layer: from, side: "right" }, to: { layer: to, side: "left" }, arrow: true, text, ...(stroke === undefined ? {} : { stroke }) })
insert({ parent: s, kind: "text", textStyle: "title", text: ${JSON.stringify(title)}, box: { x: v["layout.margin.side"], y: v["layout.region.title.y"], w: v["layout.region.body.w"], h: 120 } })
${body}
const boxes = outer.map((id) => get({ target: id }).box)
const left = Math.min(...boxes.map((box) => box.x))
const top = Math.min(...boxes.map((box) => box.y))
const w = Math.max(...boxes.map((box) => box.x + box.w)) - left
const h = Math.max(...boxes.map((box) => box.y + box.h)) - top
move({ targets: outer, box: { x: v["layout.margin.side"] + (v["layout.region.body.w"] - w) / 2, y: v["layout.region.body.y"] + (v["layout.region.body.h"] - h) / 2 } })`

export type Scenario = {
  readonly id: string
  readonly prompt: string
  readonly theme: string
  readonly script: (slide: string) => string
  readonly landed: (end: doom.Doom) => boolean
  readonly wrong: (slide: string, reference: string) => string
  readonly reason: Reason
}

export function diagramRow({ id, prompt, theme, script, landed, wrong, reason }: Scenario): SuiteRow {
  const { deck, slide } = diagramDeck(theme)
  const attempt = (text: string): Attempt => [run(text)]
  const reference = script(slide)
  return {
    task: {
      id,
      prompt,
      deck,
      want: {
        calls: 1,
        steps: [{ name: "execute", outcome: "ok" }],
        touches: [],
        landed: (end) => problemsOf(end).length === 0 && landed(end),
      },
    },
    reference: attempt(reference),
    wrong: { attempt: attempt(wrong(slide, reference)), reason },
  }
}

const serverless = {
  elements: [
    {
      name: "Shoppers",
      layer: "Internet",
      type: "Client",
      technology: "Browser",
      does: "Browse and order",
      icon: "users",
    },
    {
      name: "Load balancer",
      layer: "Public subnet",
      type: "Load balancer",
      technology: "ALB",
      does: "Ends TLS",
      icon: "aws/elb",
    },
    {
      name: "Orders",
      layer: "Private subnet",
      type: "Function",
      technology: "Lambda",
      does: "Prices orders",
      icon: "aws/lambda",
    },
    {
      name: "Orders DB",
      layer: "Data subnet",
      type: "Database",
      technology: "Aurora",
      does: "Holds orders",
      icon: "aws/aurora",
    },
  ],
  links: [
    { from: "Shoppers", to: "Load balancer", says: "Sends orders", over: "HTTPS" },
    { from: "Load balancer", to: "Orders", over: "HTTP" },
    { from: "Orders", to: "Orders DB", over: "SQL" },
  ],
  path: [],
  zones: [
    { name: "AWS Cloud", icon: "aws/cloud" },
    { name: "VPC", icon: "aws/vpc-group", within: "AWS Cloud" },
    { name: "Public subnet", icon: "aws/public-subnet", within: "VPC" },
    { name: "Private subnet", icon: "aws/private-subnet", within: "VPC" },
    { name: "Data subnet", icon: "aws/private-subnet", within: "VPC" },
  ],
}

const kubernetes = {
  elements: [
    {
      name: "Shoppers",
      layer: "Internet",
      type: "Client",
      technology: "Browser",
      does: "Browse and buy",
      icon: "users",
    },
    {
      name: "Ingress",
      layer: "ingress namespace",
      type: "Ingress",
      technology: "NGINX",
      does: "Routes by path",
      icon: "k8s/ingress",
    },
    {
      name: "Orders",
      layer: "shop namespace",
      type: "Deployment",
      technology: "Go",
      does: "Takes orders",
      icon: "k8s/deployment",
    },
    {
      name: "Cart",
      layer: "shop namespace",
      type: "Deployment",
      technology: "Node.js",
      does: "Holds baskets",
      icon: "k8s/deployment",
    },
    {
      name: "Orders DB",
      layer: "data namespace",
      type: "StatefulSet",
      technology: "PostgreSQL",
      does: "Stores orders",
      icon: "tech/postgresql",
    },
    {
      name: "Cart cache",
      layer: "data namespace",
      type: "StatefulSet",
      technology: "Redis",
      does: "Caches baskets",
      icon: "tech/redis",
    },
  ],
  links: [
    { from: "Shoppers", to: "Ingress", over: "HTTPS" },
    { from: "Ingress", to: "Orders", over: "HTTP" },
    { from: "Ingress", to: "Cart", over: "HTTP" },
    { from: "Orders", to: "Orders DB", over: "SQL" },
    { from: "Cart", to: "Cart cache", over: "RESP" },
  ],
  path: [],
  zones: [
    { name: "Cluster", icon: "k8s/control-plane" },
    { name: "ingress namespace", icon: "k8s/namespace", within: "Cluster" },
    { name: "shop namespace", icon: "k8s/namespace", within: "Cluster" },
    { name: "data namespace", icon: "k8s/namespace", within: "Cluster" },
  ],
}

const incident = `
const calm = { icon: { stroke: "text2" } }
const failing = { card: { stroke: "accent5" }, icon: { stroke: "accent5" } }
const vpc = zone(s, "VPC", "aws/vpc-group", { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, calm.icon)
const subnet = zone(vpc, "Private subnet", "aws/private-subnet", undefined, calm.icon)
const api = card(subnet, "Checkout", "ECS, 4 tasks", "aws/ecs", failing)
const queue = card(subnet, "Payments queue", "SQS, 2M backlog", "aws/sqs", failing)
const worker = card(subnet, "Payments worker", "Lambda, throttled", "aws/lambda", failing)
const ledger = card(subnet, "Ledger", "RDS, healthy", "aws/rds", calm)
link(api, queue, "SQS", "accent5")
link(queue, worker, "Poll", "accent5")
link(worker, ledger, "SQL", "text2")`

const hybrid = `
const y = v["layout.region.body.y"]
const site = zone(s, "Data centre", "aws/corporate-data-center", { x: v["layout.margin.side"], y })
const aws = zone(s, "AWS Cloud", "aws/cloud", { x: 624, y })
const gcp = zone(s, "Google Cloud", "gcp/vpc", { x: 1504, y })
const ledger = card(site, "Ledger", "PostgreSQL 16", "tech/postgresql")
const orders = card(aws, "Orders API", "ECS on Fargate", "aws/ecs")
const events = card(aws, "Order events", "Kafka on MSK", "tech/kafka", { icon: { stroke: "text" } })
const analytics = card(gcp, "Analytics", "BigQuery", "gcp/bigquery")
link(ledger, orders, "VPN")
link(orders, events, "Kafka")
link(events, analytics, "gRPC")`

const partitionHosts = ["East", "West"]
const partitionBands = ["00–19", "20–39", "40–59", "60–79", "80–99"]
const partitionShards = partitionBands.map((_, index) => `Shard ${String(index + 1)}`)
const partitionReplicas = partitionShards.flatMap((shard) =>
  partitionHosts.map((layer) => ({
    name: `${shard} ${layer}`,
    type: "replica",
    layer,
    role: layer === "East" ? "Leader" : "Follower",
    technology: "",
    does: "",
  })),
)
const partitionProps = {
  title: "Each Orders shard has a follower in West",
  scope: "Orders table on the East and West database hosts",
  key: "accountId",
  strategy: "hash",
  ranges: partitionBands.map((label, index) => ({ label, shard: partitionShards[index]! })),
  parts: [
    ...partitionShards.map((name) => ({
      name,
      layer: "Orders",
      type: "shard",
      technology: "Cosmos DB",
      does: "",
      icon: "azure/cosmos-db",
    })),
    ...partitionReplicas,
  ],
  zones: partitionHosts.map((name) => ({ name, icon: "" })),
  links: partitionReplicas.map(({ name }, index) => ({
    from: partitionShards[Math.floor(index / partitionHosts.length)],
    to: name,
    over: "Replica group",
  })),
}
const partitionScript = (slide: string, props: Readonly<Record<string, unknown>>) => `
const v = variables({})
insert({ kind: "block", block: "data-partitioning", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`

export const architectureScenarios: readonly Scenario[] = [
  {
    id: "architecture-aws-serverless",
    prompt:
      "Draw our AWS serverless web architecture: shoppers reach a load balancer in a public subnet, which invokes a Lambda in a private subnet that writes to Aurora, all inside the AWS Cloud and a VPC. Keep the official icon colours. Label the shoppers’ link Sends orders via HTTPS and label the other links with their protocols.",
    theme: "technical",
    script: (slide) => blockScript(slide, "Orders run on Lambda behind one load balancer", serverless),
    landed: (end) =>
      iconsIn(end, "aws").length >= 3 &&
      original(iconsIn(end, "aws")) &&
      Math.max(...iconsIn(end, "aws").map(({ node }) => depthOf(end, node.id, serverless.zones))) >= 3 &&
      ["Sends orders via HTTPS", "HTTP", "SQL"].every((label) => labels(end).includes(label)),
    wrong: (slide) => blockScript(slide, "Orders run on Lambda behind one load balancer", { ...serverless, zones: [] }),
    reason: "tool",
  },
  {
    id: "architecture-incident-path",
    prompt:
      "For the incident review, draw checkout's path in the VPC on the technical style, every icon in one neutral colour, and highlight only the failing path from checkout through the payments queue to the worker in the failure colour.",
    theme: "technical",
    script: (slide) => kitScript(slide, "Checkout failed when the payments queue backed up", incident),
    landed: (end) => {
      const pack = icons(end)
      const hot = looksOf(end).filter(({ stroke }) => stroke.includes(color("accent5")))
      return (
        pack.length === 6 &&
        pack.every(({ stroke }) => stroke === color("accent5") || stroke === color("text2")) &&
        hot.filter(({ icon }) => icon !== undefined).length === 3 &&
        dashedDepth(end, hot.find(({ icon }) => icon !== undefined)!.node.id) === 2 &&
        labels(end).filter((label, at, all) => all.indexOf(label) === at).length === 3 &&
        !looksOf(end).some(({ stroke }) => stroke.includes(color("accent1")))
      )
    },
    wrong: (_, script) => script.replaceAll('"accent5"', '"accent1"'),
    reason: "landed",
  },
  {
    id: "architecture-kubernetes-cluster",
    prompt:
      "Draw our Kubernetes shop: an ingress in its own namespace routes to the orders and cart deployments, which use PostgreSQL and Redis, all inside one cluster, with each namespace marked.",
    theme: "technical",
    script: (slide) => blockScript(slide, "One ingress routes the shop inside a single cluster", kubernetes),
    landed: (end) =>
      iconsIn(end, "k8s").length >= 4 &&
      iconsIn(end, "tech").length === 2 &&
      icons(end).some(
        ({ icon, node }) => icon === "k8s/control-plane" && depthOf(end, node.id, kubernetes.zones) === 1,
      ) &&
      iconsIn(end, "tech").every(({ node }) => depthOf(end, node.id, kubernetes.zones) === 2) &&
      labels(end).length === 5,
    wrong: (_, script) => script.replace('"icon":"k8s/deployment"', '"icon":"k8s/deployments"'),
    reason: "tool",
  },
  {
    id: "architecture-multi-cloud-dark",
    prompt:
      "On the midnight style, draw our hybrid setup: the ledger in our data centre feeds an orders API on AWS, which streams events through Kafka to BigQuery analytics on Google Cloud.",
    theme: "midnight",
    script: (slide) => kitScript(slide, "Order events reach Google Cloud through AWS", hybrid),
    landed: (end) =>
      iconsIn(end, "aws").length >= 2 &&
      iconsIn(end, "gcp").length >= 2 &&
      iconsIn(end, "tech").length === 2 &&
      icons(end).every(({ icon, stroke }) => (darkMarks.has(icon!) ? stroke !== "" : stroke === "")) &&
      labels(end).length === 3,
    wrong: (_, script) => script.replace(', { icon: { stroke: "text" } }', ""),
    reason: "landed",
  },
  cachePatternScenario,
  {
    id: "data-partitioning-orders-hash",
    prompt:
      "Show how the Orders table in Cosmos DB is partitioned. Hash accountId into buckets 00–19, 20–39, 40–59, 60–79 and 80–99. In order these go to Shards 1 through 5. Each shard has a leader on East and a follower on West. Leave load out of the drawing.",
    theme: "technical",
    script: (slide) => partitionScript(slide, partitionProps),
    landed: (end) => {
      const words = looksOf(end).map(({ text }) => text)
      return (
        words.some((text) => text.includes("accountId") && text.includes("Hash")) &&
        partitionBands.every((band) => words.includes(band)) &&
        words.filter((text) => text.includes("Follower") && text.includes("West")).length === 5 &&
        looksOf(end).filter(
          ({ node }) =>
            doom.propOf(node, "geometry")?.kind === "line" && doom.propOf(node, "name")?.startsWith("Assign "),
        ).length === 5
      )
    },
    wrong: (slide) => partitionScript(slide, { ...partitionProps, key: undefined, strategy: undefined }),
    reason: "tool",
  },
  ...numberedRouteScenarios,
  requestPathScenario,
  stateMachineScenario,
  containerView,
  systemLandscapeScenario,
  microservicesMapScenario,
  hybridConnectivityScenario,
  dataPipelineScenario,
  highAvailabilityScenario,
  multiRegionFailoverScenario,
  componentView,
  hubAndSpokeNetworkScenario,
  controlDataPlaneScenario,
  tenancyModelScenario,
  migrationCurrentTargetScenario,
  ...stageScenarios,
  trustZonesScenario,
  referenceStackScenario,
  serviceMeshScenario,
]

export const architectureRows: readonly SuiteRow[] = [
  ...architectureScenarios,
  bpmnProcess,
  classDiagram,
  dataFlow,
  gitGraph,
  threatModel,
  useCase,
]
  .toSorted((a, b) => a.id.localeCompare(b.id))
  .map(diagramRow)

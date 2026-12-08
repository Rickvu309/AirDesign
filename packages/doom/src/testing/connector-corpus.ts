import type { TreeNode, TreeSlide } from "../history/doom-tree.js"
import type { End, Geometry } from "../model/geometry.js"
import type { NodeId } from "../model/ids.js"
import { spot, words } from "./doom-fixtures-art.js"

type Line = Extract<Geometry, { kind: "line" }>
type Site = Extract<End, { node: NodeId }>["site"]
type Ids = Readonly<Record<string, NodeId>>

export const cardSize = { w: 240, h: 120 }

export function card(name: string, x: number, y: number, icon: string, spec?: string): TreeNode {
  return {
    type: "frame",
    name,
    props: {
      box: spot(x, y, cardSize.w, cardSize.h),
      fills: [{ kind: "solid", color: { var: "background2" } }],
      strokes: [{ kind: "solid", color: { var: "text2" } }],
      stroke: { weight: 1, align: "inside", dash: "solid" },
      radius: 8,
    },
    children: [
      {
        type: "shape",
        name: `${name} icon`,
        props: { box: spot(16, 16, 48, 48), geometry: { kind: "icon", name: icon } },
      },
      {
        type: "shape",
        name: `${name} title`,
        props: { box: spot(76, 16, 148, 40), text: words(name, { resize: "fixed", style: "body" }) },
      },
      ...(spec === undefined
        ? []
        : [
            {
              type: "shape" as const,
              name: `${name} spec`,
              props: { box: spot(76, 64, 148, 40), text: words(spec, { resize: "fixed", style: "caption" }) },
            },
          ]),
    ],
  }
}

type Link = {
  readonly from: string
  readonly to: string
  readonly says: string
  readonly route: Line["route"]
  readonly sites?: readonly [Site, Site]
  readonly along?: readonly [number, number]
}

export const linkName = ({ from, to, says }: Link): string => `${from} to ${to}: ${says}`

export function link(each: Link): TreeNode {
  const [startSite, endSite] = each.sites ?? ["r", "l"]
  const along = (at: number | undefined) => (at === undefined ? {} : { along: at })
  return {
    type: "shape",
    name: linkName(each),
    props: (ids: Ids) => ({
      box: spot(0, 0, 1, 1),
      strokes: [{ kind: "solid", color: { var: "text" } }],
      stroke: { weight: 2, align: "center", dash: "solid" },
      geometry: {
        kind: "line",
        start: { node: ids[each.from]!, site: startSite, ...along(each.along?.[0]) },
        end: { node: ids[each.to]!, site: endSite, ...along(each.along?.[1]) },
        route: each.route,
        arrows: ["none", "triangle"],
      },
      text: words(each.says, { resize: "widthAndHeight", style: "caption" }),
    }),
  }
}

type Nudge = { readonly x: number; readonly y: number }

type Diagram = {
  readonly name: string
  readonly cards: readonly TreeNode[]
  readonly links: readonly Link[]
  readonly drags?: { readonly both: Nudge; readonly start: Nudge; readonly end: Nudge }
}

export const drags = { both: { x: 40, y: 30 }, start: { x: -30, y: 50 }, end: { x: 30, y: -50 } }

export const corpus: readonly Diagram[] = [
  {
    name: "three tiers in a row",
    cards: [
      card("Client", 80, 480, "tech/react", "Browser"),
      card("Gateway", 560, 480, "aws/api-gateway", "Regional"),
      card("Orders", 1040, 480, "aws/lambda", "Node 22"),
      card("Ledger", 1520, 480, "aws/rds"),
    ],
    links: [
      { from: "Client", to: "Gateway", says: "HTTPS", route: "straight" },
      { from: "Gateway", to: "Orders", says: "gRPC", route: "straight" },
      { from: "Orders", to: "Ledger", says: "read replica", route: "straight" },
    ],
  },
  {
    name: "short links between close cards",
    cards: [
      card("Edge", 820, 120, "aws/cloudfront", "CDN"),
      card("Web", 820, 300, "aws/ecs", "Fargate"),
      card("Queue", 820, 480, "aws/sqs"),
      card("Worker", 820, 660, "aws/lambda", "Batch"),
      card("Store", 1220, 660, "aws/s3"),
    ],
    links: [
      { from: "Edge", to: "Web", says: "TLS 1.3", route: "straight", sites: ["b", "t"] },
      { from: "Web", to: "Queue", says: "SQS async", route: "straight", sites: ["b", "t"] },
      { from: "Queue", to: "Worker", says: "gRPC", route: "straight", sites: ["b", "t"] },
      { from: "Worker", to: "Store", says: "HTTPS", route: "straight" },
    ],
    drags: { both: { x: 60, y: 0 }, start: { x: -40, y: 0 }, end: { x: 40, y: 0 } },
  },
  {
    name: "label midpoint inside a third card",
    cards: [
      card("Mobile", 80, 480, "tech/typescript"),
      card("Auth", 840, 470, "aws/cognito", "Tokens"),
      card("Billing", 1600, 480, "aws/lambda", "Invoices"),
      card("Audit", 840, 760, "aws/cloudtrail"),
    ],
    links: [
      { from: "Mobile", to: "Billing", says: "TLS 1.3", route: "straight" },
      { from: "Auth", to: "Audit", says: "SQS async", route: "straight", sites: ["b", "t"] },
    ],
  },
  {
    name: "elbow along a card edge",
    cards: [
      card("Ingest", 100, 100, "aws/kinesis-data-streams", "Streams"),
      card("Cache", 820, 400, "aws/elasticache", "Redis"),
      card("Search", 1300, 700, "aws/opensearch"),
      card("Reports", 100, 700, "gcp/looker"),
    ],
    links: [
      { from: "Ingest", to: "Search", says: "SQS async", route: "elbow" },
      { from: "Reports", to: "Cache", says: "read replica", route: "elbow" },
    ],
  },
  {
    name: "curves between cards",
    cards: [
      card("Users", 120, 160, "tech/react", "Web app"),
      card("Mesh", 840, 480, "k8s/service", "Istio"),
      card("Payments", 1560, 160, "tech/graphql"),
      card("Profiles", 1560, 800, "gcp/firestore"),
      card("Admin", 120, 800, "tech/nodejs"),
    ],
    links: [
      { from: "Users", to: "Mesh", says: "HTTPS", route: "curve", sites: ["r", "t"] },
      { from: "Mesh", to: "Payments", says: "gRPC", route: "curve", sites: ["t", "l"] },
      { from: "Mesh", to: "Profiles", says: "read replica", route: "curve", sites: ["b", "l"] },
      { from: "Admin", to: "Mesh", says: "TLS 1.3", route: "curve", sites: ["r", "b"] },
    ],
  },
  {
    name: "two links between one pair",
    cards: [
      card("Producer", 200, 440, "aws/ec2", "Orders"),
      card("Consumer", 760, 440, "aws/lambda", "Fulfil"),
      card("Archive", 1440, 440, "aws/s3", "Cold"),
    ],
    links: [
      { from: "Producer", to: "Consumer", says: "SQS async", route: "straight", along: [0.4, 0.4] },
      { from: "Producer", to: "Consumer", says: "HTTPS", route: "straight", along: [0.6, 0.6] },
      { from: "Consumer", to: "Archive", says: "TLS 1.3", route: "elbow", sites: ["b", "b"] },
    ],
  },
]

export const slideOf = ({ name, cards, links }: Diagram): TreeSlide => ({
  name,
  children: [...cards, ...links.map(link)],
})

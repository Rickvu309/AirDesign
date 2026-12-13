import type { Item } from "../../../tree/index.js"

export type MeshElement = Item<"name" | "layer" | "type" | "technology" | "does", "icon">
export type MeshZone = Item<"name" | "icon", "within">
export type MeshLink = Item<"from" | "to" | "over", "says">
export type MeshProduct = Item<"name" | "owner" | "port">
export type MeshOwner = Item<"name" | "owner">

export const retailTitle = "Marketing reads Orders only through the product's Athena table"
export const retailSubtitle = "Domains own data products; identity and access management (IAM) governs access"

const source = (name: string, layer: string, technology: string, icon: string): MeshElement => ({
  name,
  layer,
  type: "source",
  technology,
  does: "",
  icon,
})
const product = (name: string, layer: string): MeshElement => ({
  name,
  layer,
  type: "product",
  technology: "",
  does: "",
})
const consumer = (name: string, layer: string, technology: string, icon: string): MeshElement => ({
  name,
  layer,
  type: "consumer",
  technology,
  does: "",
  icon,
})

const hub = "Governance"
const platform = "Data platform"

const shared: readonly MeshElement[] = [
  {
    name: "Catalogue",
    layer: hub,
    type: "catalogue",
    technology: "Glue",
    does: "Registers each product",
    icon: "aws/glue",
  },
  { name: "Access rules", layer: hub, type: "governance", technology: "IAM", does: "", icon: "aws/iam" },
  { name: "Storage", layer: platform, type: "platform", technology: "S3", does: "", icon: "aws/s3" },
  { name: "Pipelines", layer: platform, type: "platform", technology: "Glue", does: "", icon: "aws/glue" },
]

export const retailElements: readonly MeshElement[] = [
  source("Order log", "Orders domain", "Aurora", "aws/aurora"),
  product("Orders", "Orders domain"),
  source("Accounts", "Customers domain", "Aurora", "aws/aurora"),
  product("Profiles", "Customers domain"),
  ...shared,
  consumer("Marketing analytics", "Marketing domain", "Redshift", "aws/redshift"),
]

export const retailZones: readonly MeshZone[] = [
  { name: "Orders domain", icon: "" },
  { name: hub, icon: "" },
  { name: "Customers domain", icon: "" },
  { name: platform, icon: "" },
  { name: "Marketing domain", icon: "" },
]

export const retailProducts: readonly MeshProduct[] = [
  { name: "Orders", owner: "Order team", port: "Athena table" },
  { name: "Profiles", owner: "Customer team", port: "Kinesis stream" },
]

export const retailConsumers: readonly MeshOwner[] = [{ name: "Marketing analytics", owner: "Marketing team" }]

export const retailLinks: readonly MeshLink[] = [
  { from: "Orders", to: "Catalogue", over: "registers" },
  { from: "Profiles", to: "Catalogue", over: "registers" },
  { from: "Orders", to: "Marketing analytics", over: "Athena table" },
]

export const retailPosterTitle = "Marketing reads two of the four domain products, each through its own port"

export const retailPoster = {
  title: retailPosterTitle,
  subtitle: "Four retail domains own data products; identity and access management (IAM) governs access",
  elements: [
    source("Order log", "Orders domain", "Aurora", "aws/aurora"),
    product("Orders", "Orders domain"),
    source("Accounts", "Customers domain", "Aurora", "aws/aurora"),
    product("Profiles", "Customers domain"),
    source("Payment feed", "Payments domain", "Kinesis", "aws/kinesis-data-streams"),
    product("Payments", "Payments domain"),
    source("Stock levels", "Inventory domain", "DynamoDB", "aws/dynamodb"),
    product("Inventory", "Inventory domain"),
    ...shared,
    consumer("Sales reporting", "Marketing domain", "OpenSearch", "aws/opensearch"),
    consumer("Campaign targeting", "Marketing domain", "SageMaker", "aws/sagemaker"),
  ],
  zones: [
    { name: "Orders domain", icon: "" },
    { name: "Customers domain", icon: "" },
    { name: "Payments domain", icon: "" },
    { name: "Inventory domain", icon: "" },
    { name: hub, icon: "" },
    { name: platform, icon: "" },
    { name: "Marketing domain", icon: "" },
  ],
  products: [
    { name: "Orders", owner: "Order team", port: "Athena table" },
    { name: "Profiles", owner: "Customer team", port: "Kinesis stream" },
    { name: "Payments", owner: "Payments team", port: "Redshift table" },
    { name: "Inventory", owner: "Supply team", port: "Athena table" },
  ],
  consumers: [
    { name: "Sales reporting", owner: "Marketing team" },
    { name: "Campaign targeting", owner: "Marketing team" },
  ],
  links: [
    { from: "Orders", to: "Catalogue", over: "registers" },
    { from: "Profiles", to: "Catalogue", over: "registers" },
    { from: "Payments", to: "Catalogue", over: "registers" },
    { from: "Inventory", to: "Catalogue", over: "registers" },
    { from: "Orders", to: "Sales reporting", over: "Athena table" },
    { from: "Profiles", to: "Campaign targeting", over: "Kinesis stream" },
  ],
} as const satisfies {
  readonly title: string
  readonly subtitle: string
  readonly elements: readonly MeshElement[]
  readonly zones: readonly MeshZone[]
  readonly products: readonly MeshProduct[]
  readonly consumers: readonly MeshOwner[]
  readonly links: readonly MeshLink[]
}

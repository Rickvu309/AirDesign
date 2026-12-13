import { BlockPropertyError, counts, type Item, type Property } from "../../../tree/index.js"

export const slide = counts({ bands: 5, rails: 3, chips: 15, across: 3 })
export const poster = counts({ bands: 8, rails: 4, chips: 24, across: 3, acrossBesideFour: 2 })
export const least = counts({ bands: 2, rails: 2 })
export const sizes = ["auto", "slide", "poster"] as const
const closeBlock = "use layers for bands, chips or a single bracket"

type Chip = string | { readonly name: string; readonly icon?: string }
export type Band = { readonly name: string; readonly chips: readonly Chip[] }
type Rail = Item<"name", "icon">
export type Input = {
  readonly size: (typeof sizes)[number]
  readonly bands: readonly Band[]
  readonly rails: readonly Rail[]
}

export const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `reference-stack: ${note}`)
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const iconName = /^([a-z0-9-]+\/)?[a-z0-9-]{1,60}$/u
export const nameOf = (chip: Chip) => (typeof chip === "string" ? chip : chip.name)
export const iconOf = (chip: Chip) => (typeof chip === "string" ? "" : (chip.icon?.trim() ?? ""))
const isIcon = (value: unknown) =>
  value === undefined || (typeof value === "string" && (value.trim() === "" || iconName.test(value.trim())))

const isChip = (value: unknown): value is Chip =>
  typeof value === "string" ||
  (isRecord(value) &&
    typeof value.name === "string" &&
    isIcon(value.icon) &&
    Object.keys(value).every((field) => field === "name" || field === "icon"))

const isBand = (value: unknown): value is Band =>
  isRecord(value) &&
  typeof value.name === "string" &&
  Array.isArray(value.chips) &&
  value.chips.every(isChip) &&
  Object.keys(value).every((field) => field === "name" || field === "chips")

const platform: readonly Band[] = [
  {
    name: "Consumption",
    chips: [
      { name: "Dashboards", icon: "tech/grafana" },
      { name: "Notebooks", icon: "azure/databricks" },
    ],
  },
  {
    name: "Analytics",
    chips: [
      { name: "Warehouse", icon: "aws/redshift" },
      { name: "Model store", icon: "aws/sagemaker" },
    ],
  },
  {
    name: "Processing",
    chips: [
      { name: "Batch jobs", icon: "k8s/job" },
      { name: "Stream jobs", icon: "gcp/dataflow" },
    ],
  },
  {
    name: "Storage",
    chips: [
      { name: "Data lake", icon: "aws/s3" },
      { name: "Metadata", icon: "aws/glue" },
    ],
  },
  {
    name: "Infrastructure",
    chips: [
      { name: "Clusters", icon: "k8s/kubernetes" },
      { name: "Networks", icon: "aws/vpc" },
    ],
  },
]

export const concerns: readonly Rail[] = [
  { name: "Security", icon: "aws/security-hub" },
  { name: "Governance", icon: "aws/organizations" },
  { name: "Operations", icon: "aws/cloudwatch" },
]

export const bands: Property<readonly Band[]> = {
  type: `${String(least.bands)} to ${String(poster.bands)} bands, user-facing level first and shared infrastructure last, each { name, chips: [capability or { name, icon }, ...] } with 1 to ${String(slide.across)} chips`,
  default: platform,
  accepts: (value): value is readonly Band[] => Array.isArray(value) && value.every(isBand),
}

export function checkInput(raw: unknown) {
  if (!isRecord(raw)) return
  if (Object.hasOwn(raw, "groups") || Object.hasOwn(raw, "brackets"))
    refuse("rails", `a concern over some bands is a bracket: ${closeBlock}`)
  if (!Array.isArray(raw.rails)) return
  if (raw.rails.length < least.rails)
    refuse(
      "rails",
      `give at least ${String(least.rails)} concerns that span every band, each its own rail; with fewer, ${closeBlock}`,
    )
  for (const rail of raw.rails)
    if (isRecord(rail) && ["from", "to", "bands", "spans"].some((field) => Object.hasOwn(rail, field)))
      refuse(
        "rails",
        `${String(rail.name)} covers only some bands; every rail spans every band. For a concern over some bands, ${closeBlock}`,
      )
}

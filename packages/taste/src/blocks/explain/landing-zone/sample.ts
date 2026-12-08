export type Group = { readonly name: string; readonly parent?: string }
export type AccountKind = "shared" | "workload"
export type Account = {
  readonly name: string
  readonly group: string
  readonly kind: AccountKind
  readonly controls: readonly string[]
}
export type Guardrail = { readonly name: string; readonly scope: string; readonly confirmed?: boolean }

export const haldenTitle = "Both workload accounts inherit one region allow-list"
export const haldenSubtitle = "Halden Foods in AWS Organizations: a guardrail is a service control policy (SCP)"
export const haldenRoot = "Halden Foods organization root"

export const haldenGroups: readonly Group[] = [{ name: "Security" }, { name: "Infrastructure" }, { name: "Workloads" }]

export const haldenAccounts: readonly Account[] = [
  { name: "Log Archive", group: "Security", kind: "shared", controls: [] },
  { name: "Audit", group: "Security", kind: "shared", controls: [] },
  { name: "Network", group: "Infrastructure", kind: "shared", controls: [] },
  { name: "Live shop", group: "Workloads", kind: "workload", controls: ["Deny public buckets"] },
  { name: "Test shop", group: "Workloads", kind: "workload", controls: [] },
]

export const haldenGuardrails: readonly Guardrail[] = [
  { name: "Deny leaving the organization", scope: haldenRoot },
  { name: "Keep AWS CloudTrail on", scope: "Security" },
  { name: "Region allow-list: eu-west-1, eu-central-1", scope: "Workloads" },
]

export const haldenPosterTitle = "All eight workload accounts inherit one region allow-list"

export const haldenPoster = {
  groups: [
    { name: "Security" },
    { name: "Infrastructure" },
    { name: "Workloads" },
    { name: "Production", parent: "Workloads" },
    { name: "Non-production", parent: "Workloads" },
  ],
  accounts: [
    { name: "Log Archive", group: "Security", kind: "shared", controls: [] },
    { name: "Audit", group: "Security", kind: "shared", controls: [] },
    { name: "Network", group: "Infrastructure", kind: "shared", controls: [] },
    { name: "Shared tools", group: "Infrastructure", kind: "shared", controls: [] },
    { name: "Shop production", group: "Production", kind: "workload", controls: ["Deny public buckets"] },
    { name: "Payments production", group: "Production", kind: "workload", controls: [] },
    { name: "Orders production", group: "Production", kind: "workload", controls: [] },
    { name: "Data production", group: "Production", kind: "workload", controls: [] },
    { name: "Shop staging", group: "Non-production", kind: "workload", controls: [] },
    { name: "Payments staging", group: "Non-production", kind: "workload", controls: [] },
    { name: "Orders staging", group: "Non-production", kind: "workload", controls: [] },
    { name: "Data staging", group: "Non-production", kind: "workload", controls: [] },
  ],
  guardrails: [
    { name: "Deny leaving the organization", scope: haldenRoot },
    { name: "Keep AWS CloudTrail on", scope: "Security" },
    { name: "Region allow-list: eu-west-1, eu-central-1", scope: "Workloads" },
    { name: "Deny root user sign-in", scope: "Production" },
  ],
} as const satisfies {
  readonly groups: readonly Group[]
  readonly accounts: readonly Account[]
  readonly guardrails: readonly Guardrail[]
}

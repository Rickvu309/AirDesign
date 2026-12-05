export type Owner = "customer" | "provider" | "shared"
export type Layer = { readonly name: string; readonly owners: readonly Owner[] }

export const azureTitle = "Customers always own their data and identities"
export const azureSubtitle = "Azure: infrastructure (IaaS), platform (PaaS) and software as a service (SaaS)"
export const azureProvider = "Microsoft"
export const azureModels = ["IaaS", "PaaS", "SaaS"]

const always: readonly Owner[] = ["customer", "customer", "customer"]

export const azureLayers: readonly Layer[] = [
  { name: "Customer data", owners: always },
  { name: "Configurations and settings", owners: always },
  { name: "Identities and users", owners: always },
  { name: "Client devices", owners: ["customer", "customer", "shared"] },
  { name: "Applications", owners: ["customer", "shared", "shared"] },
  { name: "Network controls", owners: ["customer", "shared", "provider"] },
  { name: "Operating system", owners: ["customer", "provider", "provider"] },
  { name: "Physical infrastructure", owners: ["provider", "provider", "provider"] },
]

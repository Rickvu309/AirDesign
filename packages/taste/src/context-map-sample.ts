export type Context = { readonly name: string; readonly does: string }
export type Relationship = {
  readonly pattern: string
  readonly upstream?: string
  readonly downstream?: string
  readonly between?: readonly string[]
  readonly upstreamPatterns?: readonly string[]
  readonly downstreamPattern?: string
}

export const insurerTitle = "An anticorruption layer shields Claims from Policy"
export const insurerSubtitle = "Domain-driven design (DDD) map of a home insurer; Policy is its legacy system"

export const insurerContexts: readonly Context[] = [
  { name: "Pricing", does: "Rates each quote by risk" },
  { name: "Policy", does: "Legacy record of policies" },
  { name: "Claims", does: "Registers and settles claims" },
  { name: "Customer", does: "Identifies each policyholder" },
  { name: "Billing", does: "Collects premiums" },
  { name: "Payments", does: "External Stripe gateway" },
]

export const insurerRelationships: readonly Relationship[] = [
  { between: ["Pricing", "Policy"], pattern: "partnership" },
  {
    upstream: "Policy",
    downstream: "Claims",
    pattern: "upstream-downstream",
    downstreamPattern: "anticorruption-layer",
  },
  { between: ["Policy", "Billing"], pattern: "shared-kernel" },
  {
    upstream: "Payments",
    downstream: "Claims",
    pattern: "upstream-downstream",
    upstreamPatterns: ["open-host-service", "published-language"],
    downstreamPattern: "conformist",
  },
  {
    upstream: "Payments",
    downstream: "Billing",
    pattern: "upstream-downstream",
    upstreamPatterns: ["open-host-service", "published-language"],
    downstreamPattern: "anticorruption-layer",
  },
  { upstream: "Customer", downstream: "Billing", pattern: "customer-supplier" },
]

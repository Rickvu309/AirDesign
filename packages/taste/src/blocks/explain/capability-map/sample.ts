export type Tone = "positive" | "caution" | "negative" | "neutral"
export type Capability = {
  readonly name: string
  readonly subcapabilities: readonly string[]
  readonly status?: string
}
export type Domain = { readonly name: string; readonly capabilities: readonly Capability[] }
export type Status = {
  readonly dimension: string
  readonly categories: readonly { readonly name: string; readonly tone: Tone }[]
}

export const bankStatus: Status = {
  dimension: "Investment priority",
  categories: [
    { name: "Invest", tone: "positive" },
    { name: "Maintain", tone: "neutral" },
    { name: "Retire", tone: "negative" },
    { name: "Unassessed", tone: "caution" },
  ],
}

export const bankDomains: readonly Domain[] = [
  {
    name: "Customer",
    capabilities: [
      { name: "Win customers", subcapabilities: ["Onboard customers", "Verify identity"], status: "Maintain" },
      { name: "Serve customers", subcapabilities: ["Answer enquiries", "Settle complaints"], status: "Maintain" },
    ],
  },
  {
    name: "Products",
    capabilities: [
      { name: "Run accounts", subcapabilities: ["Open accounts", "Process payments"], status: "Maintain" },
      { name: "Lend money", subcapabilities: ["Assess borrowers", "Price loans"], status: "Invest" },
    ],
  },
  {
    name: "Risk",
    capabilities: [
      { name: "Manage capital", subcapabilities: ["Model loan losses", "Run stress tests"], status: "Invest" },
      { name: "Fight fraud", subcapabilities: ["Screen customers", "Monitor payments"], status: "Invest" },
    ],
  },
  {
    name: "Operations",
    capabilities: [
      { name: "Run branches", subcapabilities: ["Handle cash", "Print statements"], status: "Retire" },
      { name: "Stay compliant", subcapabilities: ["File returns", "Keep audit trails"], status: "Unassessed" },
    ],
  },
]

export const bankTitle = "Invest in three abilities: Lend money, Manage capital and Fight fraud"
export const bankSubtitle = "Illustrative investment priorities across four retail banking domains"

export const bankPoster = {
  size: "poster",
  title: "Lending and all three risk abilities need investment",
  subtitle: bankSubtitle,
  status: bankStatus,
  domains: [
    {
      name: "Customer",
      capabilities: [
        { name: "Win customers", subcapabilities: ["Onboard customers", "Verify identity"], status: "Maintain" },
        { name: "Serve customers", subcapabilities: ["Answer enquiries", "Settle complaints"], status: "Maintain" },
        { name: "Keep customers", subcapabilities: ["Reward loyalty", "Offer savings tips"], status: "Unassessed" },
      ],
    },
    {
      name: "Products",
      capabilities: [
        { name: "Run accounts", subcapabilities: ["Open accounts", "Process payments"], status: "Maintain" },
        { name: "Lend money", subcapabilities: ["Assess borrowers", "Price loans"], status: "Invest" },
        { name: "Issue cards", subcapabilities: ["Approve card limits", "Replace lost cards"], status: "Maintain" },
      ],
    },
    {
      name: "Risk",
      capabilities: [
        { name: "Manage capital", subcapabilities: ["Model loan losses", "Run stress tests"], status: "Invest" },
        { name: "Fight fraud", subcapabilities: ["Screen customers", "Monitor payments"], status: "Invest" },
        { name: "Manage liquidity", subcapabilities: ["Forecast cash needs", "Fund daily balances"], status: "Invest" },
      ],
    },
    {
      name: "Operations",
      capabilities: [
        { name: "Run branches", subcapabilities: ["Handle cash", "Print statements"], status: "Retire" },
        { name: "Stay compliant", subcapabilities: ["File returns", "Keep audit trails"], status: "Unassessed" },
        { name: "Manage suppliers", subcapabilities: ["Sign contracts", "Pay invoices"], status: "Maintain" },
      ],
    },
  ],
} as const

import { optionsBlock } from "../../../families/tables/index.js"

export const optionsTable = optionsBlock({
  name: "options-table",
  root: "Options",
  criteriaShare: "{layout.region.optionsTable.criteriaShare}",
  evidence: ["A shortlist with comparable criteria", "Alternatives with comparable criteria"],
  purpose: "Recommend one option.",
  minimum: { w: "{sizing.optionsTable.minimum.w}" },
  guidance:
    'Two to five options as columns, the criteria that decide as rows, each entry in the same unit across its row. Start an entry, or each line of it, with + for in favour, − for against, ! for a caveat or = for no difference, and the block draws the mark. An empty entry reads Not assessed; write Not applicable where a criterion does not apply. Set focus to the recommended option, or "" while the decision is open, and keep its unfavourable entries.',
  rows: [
    ["Criterion", "Build in-house", "Buy a platform", "Partner"],
    ["Cost over five years", "− $6.2M", "+ $3.9M", "! $4.4M"],
    ["Time to launch", "− 14 months", "+ 5 months", "+ 3 months"],
    ["Customer data", "+ Held by us", "+ Held by us", "− Held by the partner"],
    ["Control of the roadmap", "+ Full", "! Shared with the vendor", "− None"],
    ["Delivery risk", "− High: a new team of 12", "! Medium: one data migration", "+ Low: the partner runs it"],
  ],
  focus: "Buy a platform",
})

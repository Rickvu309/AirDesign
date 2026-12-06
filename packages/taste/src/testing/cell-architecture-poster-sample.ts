import type { Sample } from "./fixture-variants.js"

const role = (name: string, type: string, technology: string, does: string, over: string, icon: string) => ({
  name,
  type,
  technology,
  does,
  over,
  icon,
})

export const cellArchitecturePoster: Sample = {
  size: "poster",
  title: "A database failure in cell 2 stops orders for a third of customers",
  router: [
    { name: "Route 53", type: "Entry", technology: "", does: "Resolves the shop domain", icon: "aws/route-53" },
    {
      name: "Cell router",
      type: "Router",
      technology: "AWS Lambda",
      does: "Key: customer name",
      over: "HTTPS",
      icon: "aws/lambda",
    },
  ],
  roles: [
    role("Orders API", "Service", "AWS Fargate", "Takes orders", "HTTPS", "aws/fargate"),
    role("Order workers", "Workers", "AWS Lambda", "Fulfil orders", "Events", "aws/lambda"),
    role("Orders table", "Database", "Aurora", "Stores orders", "SQL", "aws/aurora"),
  ],
  cells: [
    { name: "Cell 1", keys: "Names A–H" },
    { name: "Cell 2", keys: "Names I–Q" },
    { name: "Cell 3", keys: "Names R–Z" },
  ],
  failed: "Cell 2",
  failure: "database down, 33% of customers",
}

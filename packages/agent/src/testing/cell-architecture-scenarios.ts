import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const role = (name: string, type: string, technology: string, does: string, over: string) => ({
  name,
  type,
  technology,
  does,
  over,
})

const cells = {
  title: "Cell 2's database failure stops half the orders",
  router: [{ name: "Route 53", type: "Cell router", technology: "", does: "Key: customer name" }],
  roles: [
    role("Orders API", "Service", "AWS Fargate", "Takes orders", "HTTPS"),
    role("Orders table", "Database", "Amazon Aurora", "Stores orders", "SQL"),
  ],
  cells: [
    { name: "Cell 1", keys: "Names A–M" },
    { name: "Cell 2", keys: "Names N–Z" },
  ],
  failed: "Cell 2",
  failure: "database down, 50% of customers",
}

const cellScript = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "cell-architecture", parent: "${slide}", ...${JSON.stringify(props)} })`

const cellArchitecture: Scenario = {
  id: "cell-architecture-orders",
  prompt:
    "Draw our cell-based order system on AWS: Route 53 routes each customer by name to one of two identical cells, A–M to cell 1 and N–Z to cell 2. Each cell runs an Orders API on AWS Fargate and an orders table in Amazon Aurora. Show cell 2's database failing and that it reaches 50% of customers.",
  theme: "consulting",
  script: (slide) => cellScript(slide, cells),
  landed: (end) =>
    ["failed: database down", "Names A–M", "Route 53"].every((words) =>
      looksOf(end).some(({ text }) => text.includes(words)),
    ),
  wrong: (slide) => cellScript(slide, { ...cells, failed: "" }),
  reason: "tool",
}

export const cellArchitectureRow = diagramRow(cellArchitecture)
